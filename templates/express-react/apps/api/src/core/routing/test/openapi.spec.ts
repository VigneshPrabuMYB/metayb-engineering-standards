import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildOpenApi } from '../openapi.js';
import { buildRouteTable } from '../route-table.js';
import { defineFeature, route } from '../routes.js';

const ok = () => ({ ok: true });
const things = defineFeature({
  name: 'things',
  policy: { 'things.get': { user: 'own' }, 'things.list': { user: 'own' }, 'things.create': { user: 'own' } },
  routes: () => [
    route({
      method: 'GET',
      path: '/things/:id',
      action: 'things.get',
      params: z.strictObject({ id: z.uuid() }),
      handler: ok,
    }),
    route({
      method: 'GET',
      path: '/things',
      action: 'things.list',
      query: z.strictObject({
        limit: z.coerce.number().int().min(1).max(100).default(20),
        cursor: z.string().optional(),
      }),
      headers: z.strictObject({ 'idempotency-key': z.string().optional() }),
      handler: ok,
    }),
    route({
      method: 'POST',
      path: '/things',
      action: 'things.create',
      body: z.strictObject({ title: z.string().min(1).max(200) }),
      handler: ok,
    }),
  ],
});
const health = defineFeature({
  name: 'health',
  routes: () => [route({ method: 'GET', path: '/health', public: 'liveness; no data', handler: ok })],
});

const doc = () => {
  const { routes } = buildRouteTable([things, health], {} as never, { machineCallers: [] });
  return buildOpenApi(routes, { title: 'Test API', version: '0.1.0', serverUrl: 'http://localhost:3999' });
};

describe('buildOpenApi (the API description ZAP scans; built from the route table, never served)', () => {
  it('lists every route with its full path in OpenAPI form, and the server to scan', () => {
    const spec = doc();
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.servers).toEqual([{ url: 'http://localhost:3999' }]);
    expect(Object.keys(spec.paths).sort()).toEqual(['/v1/health', '/v1/things', '/v1/things/{id}']);
    expect(Object.keys(spec.paths['/v1/things'] ?? {}).sort()).toEqual(['get', 'post']);
    expect(spec.paths['/v1/things/{id}']?.get?.operationId).toBe('things.get');
  });

  it('describes path, query and header parameters, and the JSON body, from the route schemas', () => {
    const spec = doc();
    expect(spec.paths['/v1/things/{id}']?.get?.parameters).toEqual([
      { name: 'id', in: 'path', required: true, schema: expect.objectContaining({ type: 'string', format: 'uuid' }) },
    ]);
    const list = spec.paths['/v1/things']?.get?.parameters ?? [];
    expect(list.map((p) => `${p.in}:${p.name}:${p.required}`)).toEqual([
      'query:limit:false',
      'query:cursor:false',
      'header:idempotency-key:false',
    ]);
    const body = spec.paths['/v1/things']?.post?.requestBody;
    expect(body?.required).toBe(true);
    expect(body?.content['application/json'].schema).toMatchObject({
      type: 'object',
      properties: { title: { type: 'string', minLength: 1, maxLength: 200 } },
      additionalProperties: false,
    });
  });

  it('marks login: bearer token on protected routes, none on public ones', () => {
    const spec = doc();
    expect(spec.components.securitySchemes.bearer).toEqual({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
    expect(spec.paths['/v1/things']?.post?.security).toEqual([{ bearer: [] }]);
    expect(spec.paths['/v1/health']?.get?.security).toEqual([]);
  });
});
