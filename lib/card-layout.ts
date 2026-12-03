import { z } from "zod";

export const CARD_WIDTH = 1011;
export const CARD_HEIGHT = 638;
const field = z.object({
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
}).refine(({ x, y, width, height }) => x + width <= CARD_WIDTH && y + height <= CARD_HEIGHT);

export const layoutSchema = z.object({
  photo: field,
  name: field,
  registration: field,
  signature: field,
  department: field,
});

export const demoLayout = {
  photo: { x: 58, y: 205, width: 203, height: 245 },
  name: { x: 317, y: 218, width: 630, height: 54 },
  registration: { x: 317, y: 307, width: 630, height: 39 },
  department: { x: 317, y: 379, width: 630, height: 39 },
  signature: { x: 317, y: 457, width: 195, height: 55 },
};

export type CardLayout = z.infer<typeof layoutSchema>;
