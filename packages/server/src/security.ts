import type { FastifyInstance } from 'fastify';

/**
 * The server is only for this computer. Checking Host stops DNS rebinding; checking Origin stops
 * other pages open in the browser from calling the API.
 */
export function protectLocalServer(app: FastifyInstance, port: number) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  const origins = hosts.map((host) => `http://${host}`);
  app.addHook('onRequest', async (request, reply) => {
    const { host, origin } = request.headers;
    if (!host || !hosts.includes(host) || (origin && !origins.includes(origin))) {
      return reply.code(403).send({ message: 'Request refused.' });
    }
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
  });
}
