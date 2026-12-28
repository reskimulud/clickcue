import { defineConfig } from 'prisma/config';

// Generation requires no database. Only the release job supplies a direct URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.VERCEL_ENV === 'preview' ? undefined : process.env.DATABASE_URL },
});
