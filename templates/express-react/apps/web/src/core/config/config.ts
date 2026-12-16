// The web app's settings (the only place that reads import.meta.env). Everything here is PUBLIC:
// VITE_ values are built into the bundle every visitor downloads, so they never hold secrets.

import { z } from 'zod';
import { type ProjectSettings, projectEnv as defaultProjectEnv } from './project';

export interface WebConfig {
  readonly apiUrl: string;
  readonly localAuthUrl?: string;
  readonly isProduction: boolean;
  /** The project's own VITE_ variables, declared in config/project.ts. */
  readonly project: Readonly<ProjectSettings>;
}

export class WebConfigError extends Error {
  constructor(readonly variables: readonly string[]) {
    super(`Invalid web settings: ${variables.join(', ')}. See apps/web/env.example.`);
    this.name = 'WebConfigError';
  }
}

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end -= 1;
  return value.slice(0, end);
}

const httpUrl = z.url({ protocol: /^https?$/ }).transform(trimTrailingSlashes);

const Env = z.object({
  VITE_API_URL: httpUrl,
  VITE_LOCAL_AUTH_URL: httpUrl.optional(),
  PROD: z.boolean().default(false),
});

export type WebEnv = Record<string, unknown>;

const issueNames = (result: { error?: z.ZodError }): string[] =>
  result.error ? result.error.issues.map((issue) => String(issue.path[0])) : [];

function checkProjectNames(projectEnv: z.ZodObject): void {
  for (const name of Object.keys(projectEnv.shape)) {
    if (!name.startsWith('VITE_')) throw new Error(`${name} must start with VITE_ (src/core/config/project.ts).`);
    if (name in Env.shape) throw new Error(`${name} is a core setting: rename it in src/core/config/project.ts.`);
  }
}

export function loadWebConfig(env: WebEnv = import.meta.env, projectEnv: z.ZodObject = defaultProjectEnv): WebConfig {
  checkProjectNames(projectEnv);
  const parsed = Env.safeParse(env);
  const project = projectEnv.safeParse(env);
  if (!parsed.success || !project.success) {
    throw new WebConfigError([...new Set([...issueNames(parsed), ...issueNames(project)])].sort());
  }
  const { VITE_API_URL: apiUrl, VITE_LOCAL_AUTH_URL: localAuthUrl, PROD: isProduction } = parsed.data;
  if (isProduction && !apiUrl.startsWith('https://')) throw new WebConfigError(['VITE_API_URL']);
  return Object.freeze({
    apiUrl,
    isProduction,
    ...(localAuthUrl ? { localAuthUrl } : {}),
    project: Object.freeze(project.data as ProjectSettings),
  });
}
