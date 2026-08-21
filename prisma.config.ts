import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// `prisma generate` only needs the schema, not a live connection — this
// fallback keeps client generation working during Docker image builds where
// DATABASE_URL isn't set yet. `migrate`/`studio` always use the real value.
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://placeholder:placeholder@localhost:5432/placeholder';

export default defineConfig({
  schema: 'backend/prisma/schema.prisma',
  migrations: { path: 'backend/prisma/migrations' },
  datasource: { url: databaseUrl },
});
