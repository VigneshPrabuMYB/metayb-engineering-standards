// Writes the API's OpenAPI description to a file, for the ZAP scan (npm run scan) and other tools.
//   tsx src/openapi.ts <output file> <server URL the scanner should call>
// Built from the same createApp() as main.ts, so it lists exactly the routes the app serves.

import { writeFileSync } from 'node:fs';
import { createApp } from './app.js';
import { loadConfig } from './core/index.js';

const [output, serverUrl] = process.argv.slice(2);
if (!output || !serverUrl) throw new Error('Usage: tsx src/openapi.ts <output file> <server URL>');
const server = createApp(loadConfig());
const document = server.openApi({ title: 'API', version: '0.1.0', serverUrl });
writeFileSync(output, `${JSON.stringify(document, null, 2)}\n`);
await server.close();
