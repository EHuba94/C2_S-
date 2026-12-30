import { ADDRESS } from './ports';
import { startRun, stopRun } from './session';
import { expect, test } from './setup';

test.use({ baseURL: ADDRESS.interventions });

test('a signal reaches the participant screen in under 200 ms', async ({ page, request }) => {
  const { participant } = await startRun(page, request, { name: 'Speed of signals' });
  const model = new WebSocket(`${ADDRESS.interventions.replace('http', 'ws')}/ws/signals`);
  await new Promise((resolve) => model.addEventListener('open', resolve, { once: true }));
  const viaSocket = (signal: string) => Promise.resolve(model.send(JSON.stringify({ signal })));
  const viaHttp = (signal: string) => request.post('/api/signals', { data: { signal } });

  const delays: number[] = [];
  for (let i = 0; i < 20; i++) {
    const hide = i % 2 === 0;
    // Resolves in the frame after the one that drew the change, when it is on the screen.
    const shown = await participant.evaluateHandle((hidden) => {
      const root = document.querySelector<HTMLElement>('[data-track-id="a1"]')!;
      return {
        time: new Promise<number>((resolve) => {
          const look = () =>
            (root.style.display === 'none') === hidden
              ? requestAnimationFrame(() => resolve(Date.now()))
              : requestAnimationFrame(look);
          look();
        }),
      };
    }, hide);
    const sent = Date.now();
    await (i % 4 < 2 ? viaHttp : viaSocket)(hide ? 'HIGH_LOAD' : 'NORMAL_LOAD');
    delays.push((await shown.evaluate(({ time }) => time)) - sent);
  }
  model.close();
  console.log(`Signal to screen, ms: ${delays.join(' ')}`);
  expect(Math.max(...delays)).toBeLessThan(200);
  await stopRun(page);
});
