// These schemas define commands, player state, and scope messages across extension contexts.

import * as v from 'valibot';
import { scopePoints, type ClipScope } from '@/domain/clipper-scope-trace';
import { UnitIdSchema } from '@nightcorify/formats/domain/mix-settings';
import { MixSchema, PlayerStatusSchema, type Mix, type PlayerState } from '@nightcorify/formats/domain/player-state';

export const playerMarkerKey = 'nightcorify.player';
export const playerMessage = {
  get: 'nightcorify:get',
  set: 'nightcorify:set',
  clipScope: 'nightcorify:clip-scope',
} as const;

export type Command = { type: typeof playerMessage.get } | ({ type: typeof playerMessage.set } & Mix);

export const CommandSchema: v.GenericSchema<unknown, Command> = v.union([
  v.object({ type: v.literal(playerMessage.get) }),
  v.intersect([v.object({ type: v.literal(playerMessage.set) }), MixSchema]),
]);

export const PlayerStateSchema: v.GenericSchema<unknown, PlayerState> = v.intersect([MixSchema, PlayerStatusSchema]);

const trace = v.pipe(v.array(v.pipe(v.number(), v.finite())), v.length(scopePoints));
export const ClipScopeSchema: v.GenericSchema<ClipScope | null> = v.nullable(v.object({ input: trace, output: trace }));
export const ClipScopeRequestSchema: v.GenericSchema<{ type: typeof playerMessage.clipScope; unitId: string }> =
  v.object({ type: v.literal(playerMessage.clipScope), unitId: UnitIdSchema });
