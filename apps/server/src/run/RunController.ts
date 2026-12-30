import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  createParticipantSession,
  participantActionSchema,
  researcherCommandSchema,
  type ParticipantMessage,
  type ParticipantView,
  type ReceivedSignal,
  type Signal,
  type ParticipantSession,
  type ResearcherCommand,
  type ResearcherMessage,
  type Scenario,
} from '@c2/core';
import type { WebSocket } from 'ws';
import { isAreaSaved } from '../mapAreas';
import { loadScenario } from '../scenarios';
import { Run } from './Run';
import { RunFolder } from './RunFolder';

const TICK_MS = 50;

interface LoadedRun {
  run: Run;
  scenario: Scenario;
  participantCode: string;
  session: ParticipantSession;
  folder: RunFolder | null;
}

const signalsOf = ({ rules }: Scenario): string[] => [
  ...new Set(
    rules.flatMap(({ trigger, revert }) =>
      [trigger, revert].flatMap((when) => (when.on === 'signal' ? [when.signal] : [])),
    ),
  ),
];

/** Owns the current run and keeps every open window up to date. */
export class RunController {
  private current: LoadedRun | null = null;
  private readonly researchers = new Set<WebSocket>();
  private readonly participants = new Set<WebSocket>();
  private readonly timer = setInterval(() => this.tick(), TICK_MS);
  private lastSent = '';
  private sentView: ParticipantView | null = null;
  private lastSignal: ReceivedSignal | null = null;

  constructor(
    private readonly dataDir: string,
    private readonly softwareVersion: string,
  ) {}

  close(): void {
    clearInterval(this.timer);
  }

  addResearcher(socket: WebSocket): void {
    this.researchers.add(socket);
    socket.on('close', () => this.researchers.delete(socket));
    socket.on('message', (data) => void this.handleCommand(socket, String(data)));
    this.send(socket, this.researcherState());
  }

  addParticipant(socket: WebSocket): void {
    this.participants.add(socket);
    socket.on('close', () => {
      this.participants.delete(socket);
      this.sendState();
    });
    socket.on('message', (data) => this.handleAction(socket, String(data)));
    this.sendSession(socket);
    this.sendState();
  }

  /** The table of the current run, for the download. */
  csvOf(outputId: string): string | null {
    const folder = this.current?.folder;
    return folder?.id === outputId ? folder.csv : null;
  }

  /** Takes a signal from the workload model at any time, so its connection can be tested early. */
  signal(signal: Signal): ReceivedSignal {
    const result = this.current?.run.signal(signal) ?? { run: 'none', started: [], ended: [] };
    this.lastSignal = { ...signal, ...result, time: new Date().toISOString() };
    this.sendView();
    this.sendState();
    return this.lastSignal;
  }

  private async handleCommand(socket: WebSocket, text: string): Promise<void> {
    try {
      const command = researcherCommandSchema.safeParse(JSON.parse(text));
      if (!command.success) throw new Error(command.error.issues[0]!.message);
      await this.execute(command.data);
    } catch (error) {
      this.send(socket, { type: 'problem', message: (error as Error).message });
    }
    this.sendState();
  }

  private handleAction(socket: WebSocket, text: string): void {
    if (!this.current) return;
    const { run } = this.current;
    const before = run.view.live;
    let action: unknown;
    try {
      action = JSON.parse(text);
    } catch {
      return;
    }
    const checked = participantActionSchema.safeParse(action);
    if (checked.success) run.handle(checked.data);
    this.sendView();
    if (run.view.live !== before) return;
    if (!checked.success || !['click', 'safety_alert'].includes(checked.data.type)) {
      // The window has already shown its own change. Correct it if the change was refused.
      this.send(socket, { type: 'live', ...run.view });
    }
  }

  private async execute(command: ResearcherCommand): Promise<void> {
    switch (command.type) {
      case 'load':
        return this.load(command.file, command.participantCode);
      case 'start':
        return this.current?.run.start();
      case 'pause':
        return this.current?.run.pause();
      case 'stop':
        return this.current?.run.stop();
    }
  }

  private async load(file: string, participantCode: string): Promise<void> {
    const result = await loadScenario(join(this.dataDir, 'scenarios'), file);
    if (!result.ok) throw new Error(result.problems.join('\n'));
    const status = this.current?.run.status;
    if (status === 'running' || status === 'paused') {
      throw new Error('Stop the current run before loading another scenario');
    }
    const { scenario } = result;
    const { style, savedArea } = scenario.map;
    if (style === 'clean' && savedArea && !isAreaSaved(join(this.dataDir, 'maps'), savedArea)) {
      throw new Error(
        `The saved map area "${savedArea}" is missing on this computer. Copy its folder to data/maps, or save the area again in the scenario editor.`,
      );
    }
    const time = { now: () => performance.now(), wall: () => Date.now() };
    const loaded: LoadedRun = {
      scenario,
      participantCode,
      session: createParticipantSession(randomUUID(), scenario),
      folder: null,
      run: new Run(
        scenario,
        time,
        (startedAt) =>
          (loaded.folder = new RunFolder(
            join(this.dataDir, 'runs'),
            startedAt,
            scenario,
            participantCode,
          )),
        { scenario: scenario.name, participantCode, softwareVersion: this.softwareVersion },
      ),
    };
    this.current = loaded;
    for (const participant of this.participants) this.sendSession(participant);
  }

  private tick(): void {
    if (!this.current) return;
    const { run, folder } = this.current;
    run.advance();
    this.sendView();
    // Between changes of status, one update per second is enough: windows run their own clock.
    const key = [
      run.status,
      Math.floor(run.seconds),
      folder?.problem,
      run.activeInterventions,
    ].join();
    if (key !== this.lastSent) this.sendState();
    this.lastSent = key;
  }

  private sendState(): void {
    const state = this.researcherState();
    for (const researcher of this.researchers) this.send(researcher, state);
    if (!this.current) return;
    const { status, seconds } = this.current.run;
    for (const participant of this.participants) {
      this.send(participant, { type: 'clock', status, seconds });
    }
  }

  private sendSession(socket: WebSocket): void {
    this.send(socket, { type: 'session', session: this.current?.session ?? null });
    if (this.current) this.send(socket, { type: 'live', ...this.current.run.view });
  }

  /** Tells every participant window what to show, if that has changed. */
  private sendView(): void {
    const view = this.current?.run.view;
    if (!view || view === this.sentView) return;
    this.sentView = view;
    for (const participant of this.participants) this.send(participant, { type: 'live', ...view });
  }

  private researcherState(): ResearcherMessage {
    const { current } = this;
    return {
      type: 'state',
      participantConnected: this.participants.size > 0,
      lastSignal: this.lastSignal,
      run: current && {
        outputId: current.folder?.id ?? null,
        scenarioName: current.scenario.name,
        participantCode: current.participantCode,
        status: current.run.status,
        seconds: current.run.seconds,
        durationSeconds: current.scenario.durationSeconds,
        activeInterventions: current.run.activeInterventions,
        usedSignals: signalsOf(current.scenario),
        saveProblem: current.folder?.problem ?? null,
      },
    };
  }

  private send(socket: WebSocket, message: ResearcherMessage | ParticipantMessage): void {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
  }
}
