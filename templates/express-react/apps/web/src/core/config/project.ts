// The project's own VITE_ variables. This file belongs to the project: npm run standards:sync never
// changes it, while the rest of src/core is managed by the standards (decided 2026-12-15).
// Everything here is PUBLIC: VITE_ values are built into the bundle every visitor downloads, so they
// never hold secrets. Add each variable here as a Zod field and to apps/web/env.example; code reads
// them as config.project.<NAME>. Names must start with VITE_; a core name is refused.

import { z } from 'zod';

export const projectEnv = z.object({
  // VITE_SUPPORT_URL: z.url(),
});

export type ProjectSettings = z.output<typeof projectEnv>;
