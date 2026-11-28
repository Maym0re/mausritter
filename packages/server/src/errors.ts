/**
 * Domain/application errors thrown by services. Procedures translate them into the typed
 * errors declared in the contract, so services stay independent of the RPC framework.
 */
export type AppErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VERSION_CONFLICT'
  | 'INVITE_INVALID'
  | 'LAST_GM'
  | 'RULE_VIOLATION'
  | 'BAD_NOTATION'
  | 'MAP_RULE'
  | 'PURSE_RULE'
  | 'NOTE_RULE'
  | 'SITE_RULE'
  | 'TABLE_RULE'
  | 'TRAVEL_RULE'
  | 'SESSION_RULE'
  | 'FACTION_RULE'
  | 'PORTRAIT_RULE';

export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    readonly data?: Record<string, unknown>,
  ) {
    super(code);
    this.name = 'AppError';
  }
}

export const fail = (code: AppErrorCode, data?: Record<string, unknown>): never => {
  throw new AppError(code, data);
};
