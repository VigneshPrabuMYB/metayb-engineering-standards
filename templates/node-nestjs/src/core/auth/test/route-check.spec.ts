import { Controller, Get, Module, Post } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Action, Public } from '../decorators';
import { definePolicy, PolicyRegistry } from '../policy';
import { RouteCheck } from '../route-check';

@Controller('things')
class ThingsController {
  @Get('open')
  @Public()
  open(): string {
    return 'ok';
  }

  @Get(':id')
  @Action('things.get')
  get(): string {
    return 'ok';
  }

  @Post()
  @Action('things.create')
  create(): string {
    return 'ok';
  }

  @Get()
  forgotten(): string {
    return 'oops';
  }
}

@Module({ imports: [DiscoveryModule], controllers: [ThingsController], providers: [PolicyRegistry, RouteCheck] })
class TestModule {}

async function routeCheck(): Promise<RouteCheck> {
  const moduleRef = await Test.createTestingModule({ imports: [TestModule] }).compile();
  moduleRef.get(PolicyRegistry).add(definePolicy({ 'things.get': { user: 'own' } }));
  return moduleRef.get(RouteCheck);
}

describe('RouteCheck (decision A6)', () => {
  it('lists every route with its method, path, public flag and action', async () => {
    const routes = (await routeCheck()).listRoutes();
    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ method: 'GET', path: '/things/open', isPublic: true }),
        expect.objectContaining({ method: 'GET', path: '/things/:id', action: 'things.get' }),
        expect.objectContaining({ method: 'POST', path: '/things', action: 'things.create' }),
      ]),
    );
  });

  it('reports a route with neither @Public() nor @Action(), and an action without a policy row', async () => {
    const problems = (await routeCheck()).problems();
    expect(problems).toHaveLength(2);
    expect(problems.join('\n')).toMatch(/GET \/things \(ThingsController.forgotten\) has neither/);
    expect(problems.join('\n')).toMatch(/"things.create" has no policy row/);
  });

  it('stops the app at startup when a route is unprotected', async () => {
    const check = await routeCheck();
    expect(() => check.onApplicationBootstrap()).toThrow(/Unprotected routes/);
  });
});
