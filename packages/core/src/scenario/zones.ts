import { z } from 'zod';

export const lonLatSchema = z.strictObject({
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-85).max(85),
});

export const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a color such as #ffb000');

const shapeSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('polygon'),
    /** Corners in order, without repeating the first one at the end. */
    corners: z.array(lonLatSchema).min(3),
  }),
  z.strictObject({
    kind: z.literal('circle'),
    center: lonLatSchema,
    radiusNm: z.number().positive(),
  }),
  z.strictObject({
    kind: z.literal('rectangle'),
    southWest: lonLatSchema,
    northEast: lonLatSchema,
  }),
]);

export const zoneSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  color: colorSchema,
  shape: shapeSchema,
});

export type Zone = z.infer<typeof zoneSchema>;
