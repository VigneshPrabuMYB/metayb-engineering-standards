'use strict';
// Runs the fake OIDC issuer as a service (docker-compose `test-auth`, or `npm run auth:dev`).
// LOCAL DEVELOPMENT AND TESTS ONLY.
//   PORT        default 4010
//   HOST        default 127.0.0.1 (laptop only); docker-compose sets 0.0.0.0 inside the container
//   ISSUER_URL  default http://localhost:<PORT>  (must equal AUTH_ISSUER in the app's environment)
//   AUDIENCE    default metayb-api               (must equal AUTH_AUDIENCE)

const { createIssuer, SEEDED_USERS } = require('./issuer.cjs');

const port = Number(process.env.PORT ?? 4010);

createIssuer({
  port,
  host: process.env.HOST ?? '127.0.0.1',
  issuerUrl: process.env.ISSUER_URL ?? `http://localhost:${port}`,
  audience: process.env.AUDIENCE,
})
  .then((issuer) => {
    console.log(`test-auth: fake OIDC issuer at ${issuer.issuerUrl} (audience ${issuer.audience})`);
    console.log(`test-auth: users ${Object.keys(SEEDED_USERS).join(', ')}. Get a token: POST ${issuer.issuerUrl}/token {"username":"test-user-a"}`);
    const stop = () => issuer.stop().then(() => process.exit(0));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  })
  .catch((err) => {
    console.error(`test-auth: ${err.message}`);
    process.exit(1);
  });
