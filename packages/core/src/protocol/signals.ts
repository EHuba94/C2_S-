import { z } from 'zod';
import { signalNameSchema } from '../scenario/rules';
import type { RunStatus } from '../simulation/clock';

/** What an external workload model sends. */
export const signalSchema = z.object({
  signal: signalNameSchema,
  /** Who sent it, for the event file. */
  source: z.string().trim().max(60).optional(),
});

export type Signal = z.infer<typeof signalSchema>;

/** The answer to a signal. Both lists are empty if it changed nothing. */
export interface SignalResult {
  /** Signals have an effect only while the run is running. */
  run: RunStatus | 'none';
  started: string[];
  ended: string[];
}

export interface ReceivedSignal extends Signal, SignalResult {
  /** ISO 8601. */
  time: string;
}
