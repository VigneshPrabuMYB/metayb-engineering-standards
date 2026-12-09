import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { Actor, Scope } from './types';

export const IS_PUBLIC = 'metayb:is-public';
export const ACTION = 'metayb:action';

export interface AuthedRequest extends Request {
  actor?: Actor;
  scope?: Scope;
}

/** No login required. The route must be listed and justified as public in APPLICATION.md. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** The route's action: its API id from APPLICATION.md, e.g. @Action('notes.get'). */
export const Action = (action: string) => SetMetadata(ACTION, action);

/** The Scope that authorize() granted for this request. Pass it to the service and repository. */
export const CurrentScope = createParamDecorator((_: unknown, ctx: ExecutionContext): Scope => {
  const scope = ctx.switchToHttp().getRequest<AuthedRequest>().scope;
  if (!scope) throw new Error('CurrentScope used on a route without @Action().');
  return scope;
});

/** The verified caller. Prefer CurrentScope; use this only where no data is touched. */
export const CurrentActor = createParamDecorator((_: unknown, ctx: ExecutionContext): Actor => {
  const actor = ctx.switchToHttp().getRequest<AuthedRequest>().actor;
  if (!actor) throw new Error('CurrentActor used on a public route.');
  return actor;
});
