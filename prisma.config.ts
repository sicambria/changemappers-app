import { defineConfig } from "@prisma/config";
import 'dotenv/config';
import { assertPostgresUrl } from './scripts/db/postgres-url-policy.mjs';
import { resolveDatasourceUrl } from './scripts/db/prisma-cli-mode.mjs';

const databaseUrl = resolveDatasourceUrl(process.env, process.argv);
const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL
  ? assertPostgresUrl(process.env.SHADOW_DATABASE_URL, 'SHADOW_DATABASE_URL').toString()
  : undefined;

export default defineConfig({
  datasource: {
    url: databaseUrl,
    shadowDatabaseUrl,
  },
  migrations: {
    seed: 'tsx prisma/seed.ts',
  },
});

