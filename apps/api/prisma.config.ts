import { defineConfig } from 'prisma/config';

// The dev launcher supplies a validated local URL. Releases inject a separate migration URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.VERCEL_ENV === 'preview' ? undefined : process.env.DATABASE_URL },
});
