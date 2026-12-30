/*
  Reimagination Studio: everything it needs in Azure.

  One Container App (one warm replica) behind Entra sign-in, one storage account reached only over a private endpoint, a registry to
  pull the image from, a Speech resource for the films' voices, and Log Analytics.

  scripts/setup.ps1 runs this file twice: first without an image, which creates everything but the app and says what the app's address
  will be, then with the image and the app registrations made for that address. Later releases only change the image
  (scripts/deploy.ps1). Running it again is safe: it brings the resources back to what is written here.

  There is no storage key, connection string or SAS token in it. The storage account has shared-key access disabled, so there is no key to
  leak. The app signs in to storage, the registry and Speech with its own managed identity, and what it may do is in the role assignments
  below, which you can read, audit and revoke.
*/

targetScope = 'resourceGroup'

@description('Short name for this Studio, in lower case. Becomes part of every resource name.')
@minLength(3)
@maxLength(11)
param name string = 'studio'

@description('Which environment this is, for the resources\' tags and the app\'s deployment marker (STUDIO_DEPLOYMENT).')
param environmentName string = 'production'

@description('Where to deploy. Defaults to the resource group\'s location.')
param location string = resourceGroup().location

@description('Container image to run, with its registry and digest or tag. Empty: create everything except the app.')
param imageName string = ''

// ---- Who may use it ----

@description('Application (client) ID of the Entra app registration people sign in with.')
param authClientId string = ''

@description('The tenant whose accounts sign-in accepts. For a multi-tenant registration use "common", and list the tenants in allowedTenantIds.')
param authIssuerTenant string = tenant().tenantId

@description('Tenant IDs whose people the Studio admits (STUDIO_ALLOWED_TENANTS).')
param allowedTenantIds array = [tenant().tenantId]

@description('Email domains the Studio admits (STUDIO_ALLOWED_EMAIL_DOMAINS). Empty: everyone those tenants sign in, except guests.')
param allowedEmailDomains array = []

@description('Administrators, by email or sign-in name (STUDIO_ADMINS). They see usage and can open every workspace.')
param admins array = []

// ---- GitHub Copilot, which runs the models ----

@description('Client ID of the GitHub OAuth app people authorise, so that each person\'s own GitHub Copilot runs the models. Public.')
param githubClientId string = ''

@description('Client secret of that GitHub OAuth app. Kept as a Container App secret.')
@secure()
param githubClientSecret string = ''

// ---- Options ----

@description('Your organisation\'s name, for the plugin the Studio offers (STUDIO_ORGANISATION).')
param organisation string = ''

@description('ID of the OAuth client registration in the Teams Developer Portal that Copilot Cowork signs in with (STUDIO_PLUGIN_REFERENCE_ID). scripts/connect-cowork.ps1 sets it.')
param pluginReferenceId string = ''

@description('Fine-grained GitHub token for publishing promoted skills to a scenario library of your own. Empty: publishing stays off.')
@secure()
param scenarioLibraryToken string = ''

@description('Any other settings, by name: see docs/configuration.md.')
param settings object = {}

@description('The address people use, when you have bound a domain of your own to the app: https://studio.contoso.com. Empty: the one Container Apps gives it.')
param publicUrl string = ''

@description('Domains bound to the app, as its ingress lists them. scripts/setup.ps1 passes those it finds, so that running this again keeps them.')
param customDomains array = []

@description('vCPUs for the app (up to 4). Making a demo pack renders video beside the web server and the Copilot runtime, so 4 with 8Gi is the default.')
@allowed(['1.0', '2.0', '3.0', '4.0'])
param containerCpu string = '4.0'

@description('Memory for the app: 2 GiB for each vCPU.')
@allowed(['2Gi', '4Gi', '6Gi', '8Gi'])
param containerMemory string = '8Gi'

@description('Object IDs of people who may read the stored data and use the Speech resource directly. Usually nobody.')
param operatorPrincipalIds array = []

// ---- Keys. scripts/setup.ps1 makes them once and keeps them ----

@description('Key material for secrets at rest: people\'s GitHub tokens are sealed under a key derived from it. Keep it: changing it disconnects everyone from GitHub.')
@secure()
param evidenceCredentialKey string

/*
  Without keys of its own, the sign-in sidecar makes new ones for each revision. Every release would then sign everyone out, and answer the
  cookies already in their browsers with a bare 403. Both must be base64 of exactly 32 bytes. The defaults are new on every run, so pass
  both to keep people signed in, as scripts/setup.ps1 does.
*/
@description('Signing key for the sign-in cookie: base64 of 32 bytes.')
@secure()
param authSigningKey string = base64(substring('s${replace(newGuid(), '-', '')}', 0, 32))

@description('Encryption key for the sign-in cookie: base64 of 32 bytes.')
@secure()
param authEncryptionKey string = base64(substring('e${replace(newGuid(), '-', '')}', 0, 32))

var suffix = uniqueString(resourceGroup().id, name)
var storageName = toLower('${take(replace(name, '-', ''), 11)}${take(suffix, 11)}')
var appName = 'ca-${name}-${suffix}'
// The address Container Apps gives an app with this name in this environment, known before the app exists.
var appUrl = 'https://${appName}.${environment.properties.defaultDomain}'
var tags = {
  workload: 'reimagination-studio'
  environment: environmentName
}

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

// User-assigned, so that it can be given AcrPull before the app exists, and keeps its access if the app is deleted and made again.
resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-${name}-${suffix}'
  location: location
  tags: tags
}

// ---------------------------------------------------------------------------
// Network: storage is reached only from inside it
// ---------------------------------------------------------------------------

resource vnet 'Microsoft.Network/virtualNetworks@2023-11-01' = {
  name: 'vnet-${name}-${suffix}'
  location: location
  tags: tags
  properties: {
    addressSpace: {
      addressPrefixes: ['10.20.0.0/16']
    }
    subnets: [
      {
        // Container Apps requires a delegated subnet; /23 leaves room to grow.
        name: 'snet-infra'
        properties: {
          addressPrefix: '10.20.0.0/23'
          delegations: [
            {
              name: 'containerapps'
              properties: { serviceName: 'Microsoft.App/environments' }
            }
          ]
        }
      }
      {
        name: 'snet-pe'
        properties: {
          addressPrefix: '10.20.4.0/27'
          privateEndpointNetworkPolicies: 'Disabled'
        }
      }
    ]
  }
}

resource infraSubnet 'Microsoft.Network/virtualNetworks/subnets@2023-11-01' existing = {
  parent: vnet
  name: 'snet-infra'
}

resource peSubnet 'Microsoft.Network/virtualNetworks/subnets@2023-11-01' existing = {
  parent: vnet
  name: 'snet-pe'
}

resource blobDnsZone 'Microsoft.Network/privateDnsZones@2020-06-01' = {
  // `az.` qualified because this template declares a resource named `environment`.
  name: 'privatelink.blob.${az.environment().suffixes.storage}'
  location: 'global'
  tags: tags
}

resource blobDnsLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2020-06-01' = {
  parent: blobDnsZone
  name: 'link-${name}'
  location: 'global'
  properties: {
    virtualNetwork: { id: vnet.id }
    registrationEnabled: false
  }
}

// ---------------------------------------------------------------------------
// Storage: every person's workspace, the demo servers and the usage records
// ---------------------------------------------------------------------------

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  tags: tags
  sku: {
    // One copy of the data in three places in one datacentre. Choose Standard_ZRS or Standard_GRS if you need more.
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    allowSharedKeyAccess: false
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
    minimumTlsVersion: 'TLS1_2'
    // Reached only through the private endpoint below, which also satisfies the policies many organisations set on storage.
    publicNetworkAccess: 'Disabled'
    networkAcls: {
      defaultAction: 'Deny'
      bypass: 'AzureServices'
    }
    encryption: {
      services: {
        blob: { enabled: true, keyType: 'Account' }
      }
      keySource: 'Microsoft.Storage'
    }
  }
}

resource blobPrivateEndpoint 'Microsoft.Network/privateEndpoints@2023-11-01' = {
  name: 'pe-${storageName}-blob'
  location: location
  tags: tags
  properties: {
    subnet: { id: peSubnet.id }
    privateLinkServiceConnections: [
      {
        name: 'blob'
        properties: {
          privateLinkServiceId: storage.id
          groupIds: ['blob']
        }
      }
    ]
  }
}

resource blobPrivateDnsGroup 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2023-11-01' = {
  parent: blobPrivateEndpoint
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [
      {
        name: 'blob'
        properties: { privateDnsZoneId: blobDnsZone.id }
      }
    ]
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    deleteRetentionPolicy: {
      // A workshop removed by mistake can be recovered for a week.
      enabled: true
      days: 7
    }
  }
}

// Usage records are written once and read for at most 90 days, so they move to a cheaper tier after a month. Workspaces stay hot.
resource lifecycle 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    policy: {
      rules: [
        {
          name: 'analytics-to-cool'
          enabled: true
          type: 'Lifecycle'
          definition: {
            filters: {
              blobTypes: ['blockBlob']
              prefixMatch: ['studio/v2/analytics/']
            }
            actions: {
              baseBlob: {
                tierToCool: { daysAfterModificationGreaterThan: 30 }
              }
            }
          }
        }
      ]
    }
  }
}

resource studioContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'studio'
  properties: {
    publicAccess: 'None'
  }
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

resource registry 'Microsoft.ContainerRegistry/registries@2023-11-01-preview' = {
  name: 'cr${replace(name, '-', '')}${take(suffix, 8)}'
  location: location
  tags: tags
  sku: {
    name: 'Basic'
  }
  properties: {
    // No admin user, so no password.
    adminUserEnabled: false
    anonymousPullEnabled: false
  }
}

// ---------------------------------------------------------------------------
// Speech: the films' narration, and turning recordings into text
// ---------------------------------------------------------------------------

// Entra sign-in only, no keys: that needs the custom subdomain. Pay as you go: nothing is charged while nothing is spoken or transcribed.
resource speech 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: 'spch-${name}-${take(suffix, 8)}'
  location: location
  tags: tags
  kind: 'SpeechServices'
  sku: { name: 'S0' }
  properties: {
    customSubDomainName: '${name}-speech-${take(suffix, 8)}'
    disableLocalAuth: true
    publicNetworkAccess: 'Enabled'
  }
}

// ---------------------------------------------------------------------------
// Logs
// ---------------------------------------------------------------------------

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: 'log-${name}-${suffix}'
  location: location
  tags: tags
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
    // A ceiling on the cost: an app that restarts in a loop stops being logged for the day rather than running up a bill.
    workspaceCapping: {
      dailyQuotaGb: json('0.2')
    }
    features: {
      disableLocalAuth: true
    }
  }
}

// ---------------------------------------------------------------------------
// Role assignments
// ---------------------------------------------------------------------------

var roles = {
  acrPull: '7f951dda-4ed3-4680-a7ca-43fe172d538d'
  blobDataContributor: 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'
  blobDataReader: '2a2b9908-6ea1-4ae2-8e65-a410df84e7d1'
  speechUser: 'f2dc8367-1007-4938-bd23-fe263f013447'
}

resource acrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: registry
  name: guid(registry.id, identity.id, roles.acrPull)
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.acrPull)
  }
}

resource blobWriter 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: storage
  name: guid(storage.id, identity.id, roles.blobDataContributor)
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.blobDataContributor)
  }
}

resource speechUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: speech
  name: guid(speech.id, identity.id, roles.speechUser)
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.speechUser)
  }
}

// Owning the resource group does not let anyone read what is stored: these roles do. Reading blobs also takes a place in the network above.
resource operatorBlobReader 'Microsoft.Authorization/roleAssignments@2022-04-01' = [
  for principal in operatorPrincipalIds: {
    scope: storage
    name: guid(storage.id, principal, roles.blobDataReader)
    properties: {
      principalId: principal
      principalType: 'User'
      roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.blobDataReader)
    }
  }
]

// For trying the voices from your own machine.
resource operatorSpeechUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = [
  for principal in operatorPrincipalIds: {
    scope: speech
    name: guid(speech.id, principal, roles.speechUser)
    properties: {
      principalId: principal
      principalType: 'User'
      roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.speechUser)
    }
  }
]

// ---------------------------------------------------------------------------
// The app
// ---------------------------------------------------------------------------

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'cae-${name}-${suffix}'
  location: location
  tags: tags
  properties: {
    appLogsConfiguration: {
      // Through the diagnostic setting below, which needs no key. The 'log-analytics' destination would need the workspace's shared key.
      destination: 'azure-monitor'
    }
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
    // In the network, so that the app can reach storage. `internal: false` keeps the app itself reachable from the internet.
    vnetConfiguration: {
      infrastructureSubnetId: infraSubnet.id
      internal: false
    }
  }
}

resource environmentDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  scope: environment
  name: 'to-log-analytics'
  properties: {
    workspaceId: logs.id
    logs: [
      { category: 'ContainerAppConsoleLogs', enabled: true }
      { category: 'ContainerAppSystemLogs', enabled: true }
    ]
  }
}

resource app 'Microsoft.App/containerApps@2024-03-01' = if (!empty(imageName)) {
  name: appName
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${identity.id}': {}
    }
  }
  dependsOn: [acrPull, blobPrivateDnsGroup, blobDnsLink]
  properties: {
    environmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 3000
        transport: 'auto'
        allowInsecure: false
        customDomains: customDomains
        stickySessions: {
          affinity: 'sticky'
        }
        traffic: [
          { latestRevision: true, weight: 100 }
        ]
      }
      registries: [
        {
          server: registry.properties.loginServer
          identity: identity.id
        }
      ]
      secrets: concat(
        [
          { name: 'evidence-credential-key', value: evidenceCredentialKey }
        ],
        empty(authClientId) ? [] : [
          { name: 'auth-signing-key', value: authSigningKey }
          { name: 'auth-encryption-key', value: authEncryptionKey }
        ],
        empty(githubClientSecret) ? [] : [
          { name: 'github-client-secret', value: githubClientSecret }
        ],
        empty(scenarioLibraryToken) ? [] : [
          { name: 'scenario-library-token', value: scenarioLibraryToken }
        ]
      )
    }
    template: {
      containers: [
        {
          name: 'web'
          image: imageName
          resources: {
            // The Copilot runtime is a second process in this container, and a demo pack renders video beside both.
            cpu: json(containerCpu)
            memory: containerMemory
          }
          env: concat([
            { name: 'NODE_ENV', value: 'production' }
            // Marks a deployed app: sign-in is enforced, and local mode can never switch on.
            { name: 'STUDIO_DEPLOYMENT', value: environmentName }
            { name: 'STUDIO_PUBLIC_URL', value: empty(publicUrl) ? appUrl : publicUrl }
            // Present, it switches the app from local files to blob storage, signed in to as AZURE_CLIENT_ID.
            { name: 'STUDIO_STORAGE_ACCOUNT', value: storage.name }
            { name: 'STUDIO_KEY_PREFIX', value: 'v2/' }
            { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
            { name: 'STUDIO_EVIDENCE_CREDENTIAL_KEY', secretRef: 'evidence-credential-key' }
            { name: 'STUDIO_ALLOWED_TENANTS', value: join(allowedTenantIds, ',') }
            { name: 'STUDIO_SPEECH_ENDPOINT', value: speech.properties.endpoint }
            { name: 'STUDIO_SPEECH_RESOURCE_ID', value: speech.id }
          ], concat(
            empty(allowedEmailDomains) ? [] : [{ name: 'STUDIO_ALLOWED_EMAIL_DOMAINS', value: join(allowedEmailDomains, ',') }],
            empty(admins) ? [] : [{ name: 'STUDIO_ADMINS', value: join(admins, ',') }],
            // The Cowork connector (/api/mcp) accepts access tokens issued for the sign-in registration, and checks them itself.
            empty(authClientId) ? [] : [{ name: 'STUDIO_MCP_CLIENT_ID', value: authClientId }],
            // The GitHub OAuth app. The secret lets the server exchange the authorisation code, so a token never reaches the browser.
            empty(githubClientId) ? [] : [{ name: 'STUDIO_GITHUB_CLIENT_ID', value: githubClientId }],
            empty(githubClientSecret) ? [] : [{ name: 'STUDIO_GITHUB_CLIENT_SECRET', secretRef: 'github-client-secret' }],
            empty(scenarioLibraryToken) ? [] : [{ name: 'STUDIO_SCENARIO_LIBRARY_TOKEN', secretRef: 'scenario-library-token' }],
            empty(organisation) ? [] : [{ name: 'STUDIO_ORGANISATION', value: organisation }],
            empty(pluginReferenceId) ? [] : [{ name: 'STUDIO_PLUGIN_REFERENCE_ID', value: pluginReferenceId }],
            map(items(settings), s => { name: s.key, value: string(s.value) })
          ))
          probes: [
            {
              type: 'Liveness'
              httpGet: { path: '/api/health', port: 3000 }
              initialDelaySeconds: 15
              periodSeconds: 30
              failureThreshold: 3
            }
            {
              type: 'Readiness'
              httpGet: { path: '/api/health', port: 3000 }
              initialDelaySeconds: 5
              periodSeconds: 10
              failureThreshold: 3
            }
          ]
        }
      ]
      // A replica being replaced finishes the runs in progress first (lib/shutdown.ts); 600 seconds is the most allowed.
      terminationGracePeriodSeconds: 600
      scale: {
        // One warm replica, never more. The first visitor meets a running app, and a model run lives in its replica's memory, so a
        // second replica would lose work when it was scaled away rather than add room.
        minReplicas: 1
        maxReplicas: 1
        rules: [
          {
            name: 'http'
            http: {
              metadata: {
                concurrentRequests: '5'
              }
            }
          }
        ]
      }
    }
  }
}

// Sign-in (Easy Auth). The app trusts the x-ms-client-principal header injected here and nothing else.
resource auth 'Microsoft.App/containerApps/authConfigs@2024-03-01' = if (!empty(imageName) && !empty(authClientId)) {
  parent: app
  name: 'current'
  properties: {
    platform: {
      enabled: true
    }
    encryptionSettings: {
      containerAppAuthSigningSecretName: 'auth-signing-key'
      containerAppAuthEncryptionSecretName: 'auth-encryption-key'
    }
    globalValidation: {
      // The sidecar says who someone is, and the app decides whether they may come in (config/access.yaml), refusing everyone else itself.
      // 'RedirectToLoginPage' would answer every POST with a bare 403 that the app could not explain.
      unauthenticatedClientAction: 'AllowAnonymous'
    }
    identityProviders: {
      azureActiveDirectory: {
        enabled: true
        registration: {
          openIdIssuer: '${az.environment().authentication.loginEndpoint}${authIssuerTenant}/v2.0'
          clientId: authClientId
          // No client secret: the sidecar uses the id_token flow, so there is none to hold or renew.
        }
        validation: {
          // An ID token's audience is the client ID; an access token for the Cowork connector may name it as api://…
          allowedAudiences: [authClientId, 'api://${authClientId}']
          // Bearer tokens (the Cowork connector) must be issued to this same registration; the app checks them again. An empty list would
          // refuse every one of them with a bare 403.
          defaultAuthorizationPolicy: {
            allowedApplications: [authClientId]
          }
        }
      }
    }
    login: {
      preserveUrlFragmentsForLogins: true
      // The app's own addresses: without them, the sidecar's protection against forged requests refuses the app's own POSTs.
      allowedExternalRedirectUrls: union([appUrl], empty(publicUrl) ? [] : [publicUrl])
    }
  }
}

output appUrl string = appUrl
output appName string = appName
output registryName string = registry.name
output storageAccountName string = storage.name
output speechAccountName string = speech.name
