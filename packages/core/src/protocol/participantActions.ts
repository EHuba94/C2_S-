import { z } from 'zod';
import { FIELD_NAMES } from '../scenario/fields';
import { zoneSchema } from '../scenario/zones';

const id = z.string().min(1).max(100);

/** What the participant window can ask for. It cannot control the run. */
export const participantActionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('click'),
    /** What was under the mouse, such as "map" or "form_save". */
    target: z.string().max(40),
    /** Position in the window, and the window's size, in CSS pixels. */
    x: z.number(),
    y: z.number(),
    windowSize: z.tuple([z.number(), z.number()]),
    button: z.enum(['left', 'middle', 'right', 'other']),
    aircraftId: id.optional(),
    zoneId: id.optional(),
  }),
  z.strictObject({ type: z.literal('safety_alert') }),
  z.strictObject({
    type: z.literal('edit_field'),
    aircraftId: id,
    field: z.enum(FIELD_NAMES),
    /** Checked against the rules of the field when it is applied. */
    value: z.union([z.string(), z.number(), z.null()]),
  }),
  z.strictObject({ type: z.literal('add_zone'), zone: zoneSchema }),
  z.strictObject({ type: z.literal('edit_zone'), zone: zoneSchema }),
  z.strictObject({ type: z.literal('delete_zone'), zoneId: id }),
]);

export type ParticipantAction = z.infer<typeof participantActionSchema>;
