// A tool-level failure: returned to the caller as an MCP tool result with isError true, never as a transport error.
export class ToolError extends Error {
  code: string;
  remediation?: string;
  retryAfterSeconds?: number;
  constructor(code: string, message: string, remediation?: string, retryAfterSeconds?: number) {
    super(message);
    this.code = code;
    this.remediation = remediation;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// An authentication or authorisation failure at the HTTP layer: 401 or 403 with WWW-Authenticate, or 503 when the Studio could not decide.
export class AuthError extends Error {
  status: number;
  oauthError: string;
  constructor(status: number, oauthError: string, message: string) {
    super(message);
    this.status = status;
    this.oauthError = oauthError;
  }
}

/** The codes a ToolError carries, so that the caller knows what went wrong and what to do (connect GitHub Copilot, wait, fix the input). */
export const CODES = {
  GITHUB_NOT_CONNECTED: 'GITHUB_NOT_CONNECTED',
  GITHUB_TOKEN_EXPIRED: 'GITHUB_TOKEN_EXPIRED',
  NOT_FOUND: 'NOT_FOUND',
  FORBIDDEN: 'FORBIDDEN',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  FILE_REJECTED: 'FILE_REJECTED',
  JOB_FAILED: 'JOB_FAILED',
  FEATURE_DISABLED: 'FEATURE_DISABLED',
  RATE_LIMITED: 'RATE_LIMITED',
  CONFLICT: 'CONFLICT',
  NOT_READY: 'NOT_READY',
} as const;
