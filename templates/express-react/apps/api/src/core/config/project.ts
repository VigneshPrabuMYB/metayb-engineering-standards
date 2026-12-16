// The project's own environment variables. This file belongs to the project: npm run standards:sync
// never changes it, while the rest of src/core is managed by the standards (decided 2026-12-15).
// Add each variable here as a Zod field and to env.example. Core validates them at startup together
// with its own (the app refuses to start and names a missing or invalid one, never its value), and
// code reads them as config.project.<NAME>. A core variable name is refused.

import { z } from 'zod';

export const projectEnv = z.object({
  // EXAMPLE_PARTNER_URL: z.url({ protocol: /^https$/ }),
});

export type ProjectSettings = z.output<typeof projectEnv>;
