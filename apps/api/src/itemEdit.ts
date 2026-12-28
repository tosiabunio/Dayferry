import { z } from 'zod';
const index = z.int().nonnegative();
const value = z
  .string()
  .trim()
  .min(1)
  .max(50000)
  .regex(/^[^\r\n]+$/);
export const itemEdit = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('add'), index, value }),
  z.strictObject({ action: z.literal('rename'), index, value }),
  z.strictObject({ action: z.literal('delete'), index }),
  z.strictObject({ action: z.literal('move'), index, to: index }),
]);
