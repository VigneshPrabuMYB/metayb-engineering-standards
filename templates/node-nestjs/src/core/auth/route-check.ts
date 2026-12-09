// Decision A6: an unprotected route stops the app at startup. Every route must be @Public() or have
// an @Action() whose policy row exists. listRoutes() is also used by the [app][auth] route-table test.

import { Injectable, type OnApplicationBootstrap, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { ACTION, IS_PUBLIC } from './decorators';
import { PolicyRegistry } from './policy';

export interface RouteInfo {
  controller: string;
  handler: string;
  method: string;
  path: string;
  isPublic: boolean;
  action?: string;
}

const joinPath = (...parts: unknown[]) =>
  '/' +
  parts
    .flatMap((p) => (Array.isArray(p) ? p : [p]))
    .filter((p): p is string => typeof p === 'string' && p.length > 0)
    .map((p) => p.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');

@Injectable()
export class RouteCheck implements OnApplicationBootstrap {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly reflector: Reflector,
    private readonly registry: PolicyRegistry,
  ) {}

  listRoutes(): RouteInfo[] {
    const routes: RouteInfo[] = [];
    for (const wrapper of this.discovery.getControllers()) {
      const { metatype, instance } = wrapper;
      if (!metatype || !instance) continue;
      const prototype = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = prototype[name] as (...args: unknown[]) => unknown;
        const routePath: unknown = Reflect.getMetadata(PATH_METADATA, handler);
        if (routePath === undefined) continue;
        const targets = [handler, metatype];
        routes.push({
          controller: metatype.name,
          handler: name,
          method: RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number] ?? 'UNKNOWN',
          path: joinPath(Reflect.getMetadata(PATH_METADATA, metatype), routePath),
          isPublic: this.reflector.getAllAndOverride<boolean, string>(IS_PUBLIC, targets) === true,
          action: this.reflector.getAllAndOverride<string | undefined, string>(ACTION, targets),
        });
      }
    }
    return routes;
  }

  /** Problems that make a route unsafe; empty when every route is protected. */
  problems(): string[] {
    return this.listRoutes().flatMap((r) => {
      const where = `${r.method} ${r.path} (${r.controller}.${r.handler})`;
      if (r.isPublic) return [];
      if (!r.action) return [`${where} has neither @Public() nor @Action().`];
      if (!this.registry.has(r.action)) return [`${where}: action "${r.action}" has no policy row.`];
      return [];
    });
  }

  onApplicationBootstrap(): void {
    const problems = this.problems();
    if (problems.length > 0) {
      throw new Error(`Unprotected routes (AUTHORIZATION.md, decision A6):\n  ${problems.join('\n  ')}`);
    }
  }
}
