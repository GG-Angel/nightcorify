import * as v from 'valibot';
import { MixSchema, PlayerStatusSchema } from '@/mix/state';

export const CommandSchema = v.union([
  v.object({ type: v.literal('nightcorify:get') }),
  v.intersect([v.object({ type: v.literal('nightcorify:set') }), MixSchema]),
]);

export const PlayerStateSchema = v.intersect([MixSchema, PlayerStatusSchema]);
export type Command = v.InferOutput<typeof CommandSchema>;
