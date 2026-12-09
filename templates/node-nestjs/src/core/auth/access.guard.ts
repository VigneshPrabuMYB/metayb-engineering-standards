// The global guard on every route (AUTHORIZATION.md section 5):
//   1. @Public() routes pass without an actor.
//   2. Otherwise a valid bearer token is required (401).
//   3. The route's @Action() is checked against the policy (403), and the Scope is attached to the request.

import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { UnauthenticatedError } from '../errors/errors';
import { ACTION, type AuthedRequest, IS_PUBLIC } from './decorators';
import { Authorizer } from './policy';
import { TokenVerifier } from './token-verifier';

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

export function bearerToken(header: string | undefined): string | undefined {
  return header ? BEARER.exec(header)?.[1] : undefined;
}

/** For the error filter: does this request carry a valid login? (Unknown routes: 401 vs 404.) */
export function hasValidLogin(verifier: TokenVerifier): (request: Request) => Promise<boolean> {
  return async (request) => {
    const token = bearerToken(request.header('authorization'));
    if (!token) return false;
    try {
      await verifier.verify(token);
      return true;
    } catch {
      return false;
    }
  };
}

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: TokenVerifier,
    private readonly authorizer: Authorizer,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = bearerToken(request.header('authorization'));
    if (!token) throw new UnauthenticatedError();
    const actor = await this.verifier.verify(token);

    const action = this.reflector.getAllAndOverride<string>(ACTION, targets);
    if (!action) throw new Error('Route has neither @Public() nor @Action().'); // blocked at startup by RouteCheck
    request.actor = actor;
    request.scope = this.authorizer.authorize(actor, action);
    return true;
  }
}
