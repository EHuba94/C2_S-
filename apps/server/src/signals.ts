import { signalSchema, type ReceivedSignal, type Signal } from '@c2/core';
import type { FastifyInstance } from 'fastify';

const HTTP = '/api/signals';
const SOCKET = '/ws/signals';
export const SIGNAL_PATHS: readonly string[] = [HTTP, SOCKET];

/** How an external workload model reaches the run: one request per signal, or a lasting connection. */
export function registerSignals(
  app: FastifyInstance,
  receive: (signal: Signal) => ReceivedSignal,
): void {
  app.post(HTTP, async (request, reply) => {
    const checked = signalSchema.safeParse(request.body);
    if (!checked.success) return reply.code(400).send(explain(checked.error));
    return receive(checked.data);
  });

  app.register(async (routes) => {
    routes.get(SOCKET, { websocket: true }, (socket) => {
      socket.on('message', (data) => {
        let body: unknown;
        try {
          body = JSON.parse(String(data));
        } catch {
          body = undefined;
        }
        const checked = signalSchema.safeParse(body);
        const answer = checked.success ? receive(checked.data) : explain(checked.error);
        socket.send(JSON.stringify(answer));
      });
    });
  });
}

const explain = ({ issues }: { issues: { path: PropertyKey[]; message: string }[] }) => ({
  problems: issues.map(
    ({ path, message }) =>
      `${path.join('.') || 'signal'}: ${message}. Send JSON such as {"signal": "HIGH_LOAD"}`,
  ),
});
