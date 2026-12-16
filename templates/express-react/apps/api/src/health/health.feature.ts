import { defineFeature, route } from '../core/index.js';

/** Liveness check for load balancers. Public by design: it returns no data. */
export const healthFeature = defineFeature({
  name: 'health',
  routes: () => [
    route({
      method: 'GET',
      path: '/health',
      public: 'liveness check for load balancers; returns no data',
      handler: () => ({ status: 'ok' }),
    }),
  ],
});
