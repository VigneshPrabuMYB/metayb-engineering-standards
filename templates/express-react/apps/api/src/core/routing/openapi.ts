// OpenAPI 3.1 description of the API, built from the route table (decided 2026-12-15). It is written
// to a file for the ZAP scan (npm run scan) and other tools; the app never serves it, so the route
// list is not published.

import { z } from 'zod';
import { API_PREFIX, type TableRoute } from './route-table.js';

type JsonSchema = Record<string, unknown> & { properties?: Record<string, unknown>; required?: string[] };

export interface OpenApiParameter {
  name: string;
  in: 'path' | 'query' | 'header';
  required: boolean;
  schema: unknown;
}

export interface OpenApiOperation {
  operationId: string;
  tags: string[];
  description?: string;
  parameters: OpenApiParameter[];
  requestBody?: { required: true; content: { 'application/json': { schema: unknown } } };
  responses: Record<string, { description: string }>;
  security: Record<string, string[]>[];
}

export interface OpenApiDocument {
  openapi: '3.1.0';
  info: { title: string; version: string };
  servers: { url: string }[];
  paths: Record<string, Record<string, OpenApiOperation>>;
  components: { securitySchemes: { bearer: { type: 'http'; scheme: 'bearer'; bearerFormat: 'JWT' } } };
}

export interface OpenApiInfo {
  title: string;
  version: string;
  serverUrl: string;
}

function toJson(schema: z.ZodType): JsonSchema {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as JsonSchema;
  delete json['$schema'];
  return json;
}

function parameters(schema: z.ZodType | undefined, where: OpenApiParameter['in']): OpenApiParameter[] {
  if (!schema) return [];
  const json = toJson(schema);
  return Object.entries(json.properties ?? {}).map(([name, property]) => ({
    name,
    in: where,
    required: where === 'path' || (json.required ?? []).includes(name),
    schema: property,
  }));
}

function operation(route: TableRoute): OpenApiOperation {
  const def = route.definition;
  const op: OpenApiOperation = {
    operationId: route.action ?? `${route.feature}.${route.method.toLowerCase()}`,
    tags: [route.feature],
    parameters: [
      ...parameters(def.params, 'path'),
      ...parameters(def.query, 'query'),
      ...parameters(def.headers, 'header'),
    ],
    responses: { '2XX': { description: 'Success' }, '4XX': { description: 'Refused, in the standard error format' } },
    // A machine caller proves itself with its own signature or key, not a user token.
    security: route.public !== undefined || route.caller !== undefined ? [] : [{ bearer: [] }],
  };
  if (route.public !== undefined) op.description = `Public: ${route.public}`;
  if (route.caller !== undefined) op.description = `Machine caller: ${route.caller}`;
  if (def.body) op.requestBody = { required: true, content: { 'application/json': { schema: toJson(def.body) } } };
  return op;
}

/** Express path syntax (/notes/:id) to OpenAPI (/notes/{id}). */
const openApiPath = (path: string) =>
  path
    .split('/')
    .map((part) => (part.startsWith(':') ? `{${part.slice(1)}}` : part))
    .join('/');

export function buildOpenApi(routes: readonly TableRoute[], info: OpenApiInfo): OpenApiDocument {
  const paths: OpenApiDocument['paths'] = {};
  for (const route of routes) {
    const path = openApiPath(route.path.startsWith(API_PREFIX) ? route.path : `${API_PREFIX}${route.localPath}`);
    paths[path] = { ...paths[path], [route.method.toLowerCase()]: operation(route) };
  }
  return {
    openapi: '3.1.0',
    info: { title: info.title, version: info.version },
    servers: [{ url: info.serverUrl }],
    paths,
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  };
}
