// These schemas define commands, player state, and scope messages across extension contexts.

import * as v from 'valibot';
import { scopePoints } from '@/domain/clipper-scope-trace';
import { MixSchema, PlayerStatusSchema } from '@/domain/player-state';

export const playerMarkerKey = 'nightcorify.player';
export const playerMessage = {
  get: 'nightcorify:get',
  set: 'nightcorify:set',
  clipScope: 'nightcorify:clip-scope',
} as const;

export const CommandSchema = v.union([
  v.object({ type: v.literal(playerMessage.get) }),
  v.intersect([v.object({ type: v.literal(playerMessage.set) }), MixSchema]),
]);

export const PlayerStateSchema = v.intersect([MixSchema, PlayerStatusSchema]);
export type Command = v.InferOutput<typeof CommandSchema>;

const trace = v.pipe(v.array(v.pipe(v.number(), v.finite())), v.length(scopePoints));
export const ClipScopeSchema = v.nullable(v.object({ input: trace, output: trace }));
export const ClipScopeRequestSchema = v.object({ type: v.literal(playerMessage.clipScope) });
