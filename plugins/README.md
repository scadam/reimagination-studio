# The plugin for Copilot Cowork

[reimagination-studio](reimagination-studio) is the plugin's source: a manifest, two icons, a README, a change log and 14 skills. Each Studio makes its own plugin from it. The manifest has blanks for what differs, such as `{{STUDIO_HOST}}`, and the Studio fills them in when someone downloads the plugin: see [plugin-offer.ts](../apps/studio/src/lib/plugin-offer.ts). How to connect a Studio to Cowork: [docs/connector.md](../docs/connector.md).

## Change it

1. Change the files in `reimagination-studio`.
2. Raise `version` in `manifest.json`. Cowork replaces a plugin only with a higher version. Put the same version in the plugin's README and at the top of its `CHANGELOG.md`.
3. Check it: `npm run plugin:build -- --check`.
4. Install it in your Studio: `./scripts/deploy.ps1`. Then download the plugin, and try it in Cowork, shared with **Only you**.

To make the ZIP file without a Studio:

```powershell
npm run plugin:build -- --host studio.contoso.com --reference-id <the OAuth client registration ID>
```

The same source always gives the same file, byte for byte.

## What is checked

- The manifest: required fields, lengths, a version of three numbers, an ID, and icons of the right size.
- Cowork's limits: at most 20 skills, a description of at most 1,024 characters each, at most 20 more files per skill, 5 MB per file and 10 MB per skill, and no programs, archives, audio or video.
- The connector: an `https` address that ends in `/api/mcp`, and a registration ID that isn't a placeholder.
- Every Python script can be read by Python.

`npm test` checks the same.

## Launchpad for Cowork

This is another plugin, which helps people find work for Cowork in their own job. It's made elsewhere, and the Studio passes it on as it is: see [config/launchpad](../config/launchpad/README.md).
