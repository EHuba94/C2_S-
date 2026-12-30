import { z } from 'zod';
import type { RunStatus } from '../simulation/clock';
import type { LiveState } from '../runtime/liveState';
import type { ParticipantSession } from './participantSession';
import type { ReceivedSignal } from './signals';
import type { Visual } from '../interventions/effects';

/** What the researcher window can ask for. The participant window cannot send these. */
export const researcherCommandSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('load'),
    file: z.string(),
    participantCode: z
      .string()
      .regex(/^[A-Za-z0-9_-]{0,20}$/, 'Use up to 20 letters, digits, dashes or underscores'),
  }),
  z.strictObject({ type: z.literal('start') }),
  z.strictObject({ type: z.literal('pause') }),
  z.strictObject({ type: z.literal('stop') }),
]);

export type ResearcherCommand = z.infer<typeof researcherCommandSchema>;

export interface RunView {
  /** Name of the output folder. Set once the run has started. */
  outputId: string | null;
  scenarioName: string;
  participantCode: string;
  status: RunStatus;
  seconds: number;
  durationSeconds: number;
  activeInterventions: string[];
  /** Signals that the rules of this scenario react to. */
  usedSignals: string[];
  /** Set when results cannot be written to disk. */
  saveProblem: string | null;
}

export type ResearcherMessage =
  | {
      type: 'state';
      run: RunView | null;
      participantConnected: boolean;
      lastSignal: ReceivedSignal | null;
    }
  | { type: 'problem'; message: string };

/**
 * What the participant sees. It says how aircraft look, but not why: rule names would reveal the
 * design of the experiment.
 */
export interface ParticipantView {
  readonly live: LiveState;
  readonly visuals: Readonly<Record<string, Visual>>;
}

export type ParticipantMessage =
  | { type: 'session'; session: ParticipantSession | null }
  | ({ type: 'live' } & ParticipantView)
  | { type: 'clock'; status: RunStatus; seconds: number };

export interface ScenarioListItem {
  file: string;
  name: string;
  problems: string[];
}
