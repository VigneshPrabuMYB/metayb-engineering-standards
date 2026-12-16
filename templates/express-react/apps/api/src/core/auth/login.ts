// Reading the login from a request. Tokens come from the Authorization header only, never from the
// query string or a cookie (no cookies by default, so CSRF does not apply to the API).

import { UnauthenticatedError } from '../errors/errors.js';
import type { TokenVerifier } from './token-verifier.js';
import type { Actor } from './types.js';

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*)$/;

/** The JWT from "Bearer <jwt>", or undefined. */
export function bearerToken(header: string | undefined): string | undefined {
  return header ? BEARER.exec(header)?.[1] : undefined;
}

/** The verified actor of a request, or UnauthenticatedError (401). */
export async function actorFromHeader(verifier: TokenVerifier, header: string | undefined): Promise<Actor> {
  const token = bearerToken(header);
  if (!token) throw new UnauthenticatedError();
  return verifier.verify(token);
}

/** True when the Authorization header holds a valid login. Used to answer unknown routes (401 or 404). */
export function hasValidLogin(verifier: TokenVerifier) {
  return async (authorization: string | undefined): Promise<boolean> => {
    try {
      await actorFromHeader(verifier, authorization);
      return true;
    } catch {
      return false;
    }
  };
}
