// The app: every feature of the project, and the machine callers they accept. main.ts and the tests
// build it the same way. Add a feature here after generating it (new-module command).

import { type AppConfig, createHttpApp, type Feature, type HttpApp, type MachineVerifier } from './core/index.js';
import { healthFeature } from './health/health.feature.js';
import { notesFeature } from './modules/notes/notes.feature.js';

/** The project's features. */
export const FEATURES: readonly Feature[] = [healthFeature, notesFeature];

export interface AppOptions {
  /** Extra features (tests only: probe routes). */
  features?: readonly Feature[] | undefined;
  /** Webhooks and services, built from config, e.g. hmacSignature({ name, secret: config..., header }). */
  machineCallers?: readonly MachineVerifier[] | undefined;
}

export function createApp(config: AppConfig, options: AppOptions = {}): HttpApp {
  return createHttpApp({
    config,
    features: [...FEATURES, ...(options.features ?? [])],
    machineCallers: options.machineCallers ?? [],
  });
}
