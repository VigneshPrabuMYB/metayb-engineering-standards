// The web app's core: the only entry features import from (same rule as the API's src/core).

export {
  ApiContractError,
  ApiError,
  type ApiClient,
  type ApiMethod,
  createApiClient,
  type FieldIssue,
} from './api/api-client';
export {
  assertAuthClientAllowed,
  type AuthClient,
  type AuthUser,
  listeners,
  type SignInOptions,
} from './auth/auth-client';
export { AuthProvider, type UseAuth, useAuth } from './auth/auth-context';
export { LOCAL_TEST_USERS, localDevAuth } from './auth/local-dev-auth';
export { loadWebConfig, type WebConfig, WebConfigError } from './config/config';
