import * as v from 'valibot';
import { MixSchema, PlayerStatusSchema } from '@/mix/state';
import { scopePoints } from '@/mix/clip-scope';

export const CommandSchema = v.union([
  v.object({ type: v.literal('nightcorify:get') }),
  v.intersect([v.object({ type: v.literal('nightcorify:set') }), MixSchema]),
]);

export const PlayerStateSchema = v.intersect([MixSchema, PlayerStatusSchema]);
export type Command = v.InferOutput<typeof CommandSchema>;

const trace = v.pipe(v.array(v.pipe(v.number(), v.finite())), v.length(scopePoints));
export const ClipScopeSchema = v.nullable(v.object({ input: trace, output: trace }));
export const ClipScopeRequestSchema = v.object({ type: v.literal('nightcorify:clip-scope') });
