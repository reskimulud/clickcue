import { FastifyAdapter } from '@nestjs/platform-fastify';

// Allow JSON framing and base64 expansion without raising the cap for other routes.
export function apiAdapter() {
  const adapter = new FastifyAdapter({ trustProxy: true });
  adapter.getInstance().addHook('onRoute', (route) => {
    if (route.url === '/mcp') route.bodyLimit = 256 * 1024;
    if (route.method === 'POST' && /^\/account\/projects\/:id\/(clips|revisions)$/.test(route.url))
      route.bodyLimit = 2 * 1024 * 1024;
  });
  return adapter;
}
