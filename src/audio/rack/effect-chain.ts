// The effect chain keeps one set of audio nodes per effect unit, so reordering and retuning reuse them.

import './quiet-tone';
import type { Context, InputNode, ToneAudioNode } from 'tone/build/esm/classes.js';
import type { ClipScope } from '@/domain/clipper-scope-trace';
import { effectType, type EffectUnit } from '@/domain/mix-settings';
import { HardClipper } from '../effects/clipper/hard-clipper';
import { DistortionEffect } from '../effects/distortion/distortion';
import { Equalizer, type EqTuneResult } from '../effects/equalizer/web-audio-equalizer';
import { ReverbEffect } from '../effects/reverb/reverb';
import { Tape } from '../effects/tape/tape';

export type ChainTuneResult = EqTuneResult;

interface UnitNodes {
  input: InputNode;
  output: ToneAudioNode;
  // Each node ignores a unit of another type: a unit id never changes type.
  tune: (unit: EffectUnit) => ChainTuneResult;
  dispose: () => void;
  readScope?: () => ClipScope | null;
}

const steady: ChainTuneResult = { failed: false, fadingOut: false };

function createNodes(unit: EffectUnit, context: Context, refresh: () => void): UnitNodes {
  switch (unit.type) {
    case effectType.tape: {
      const tape = new Tape(context);
      return {
        input: tape.input,
        output: tape.output,
        tune: (next) => {
          if (next.type === effectType.tape) tape.tune(next);
          return steady;
        },
        dispose: () => tape.dispose(),
      };
    }
    case effectType.distortion: {
      const distortion = new DistortionEffect(context);
      return {
        input: distortion.input,
        output: distortion.output,
        tune: (next) => {
          if (next.type === effectType.distortion) distortion.tune(next);
          return steady;
        },
        dispose: () => distortion.dispose(),
      };
    }
    case effectType.eq: {
      const eq = new Equalizer(context, refresh);
      return {
        input: eq.input,
        output: eq.output,
        tune: (next) => (next.type === effectType.eq ? eq.tune(next) : steady),
        dispose: () => eq.dispose(),
      };
    }
    case effectType.reverb: {
      const reverb = new ReverbEffect(context, unit.decay);
      return {
        input: reverb.node,
        output: reverb.node,
        tune: (next) => {
          if (next.type === effectType.reverb) reverb.tune(next);
          return steady;
        },
        dispose: () => reverb.dispose(),
      };
    }
    case effectType.clipper: {
      const clipper = new HardClipper(context, refresh);
      return {
        input: clipper.input,
        output: clipper.output,
        tune: (next) => ({ failed: false, fadingOut: next.type === effectType.clipper && clipper.tune(next) }),
        dispose: () => clipper.dispose(),
        readScope: () => clipper.readScope(),
      };
    }
  }
}

export class EffectChain {
  private readonly units = new Map<string, UnitNodes>();
  private readonly context: Context;
  private readonly refresh: () => void;

  constructor(context: Context, refresh: () => void) {
    this.context = context;
    this.refresh = refresh;
  }

  // Tunes every unit, creating nodes for new ones unless only existing units should fade.
  tune(chain: readonly EffectUnit[], create = true): ChainTuneResult {
    const result = { ...steady };
    for (const unit of chain) {
      let nodes = this.units.get(unit.id);
      if (!nodes && create) {
        nodes = createNodes(unit, this.context, this.refresh);
        this.units.set(unit.id, nodes);
      }
      if (!nodes) continue;
      const { failed, fadingOut } = nodes.tune(unit);
      result.failed ||= unit.on && failed;
      result.fadingOut ||= fadingOut;
    }
    return result;
  }

  nodes(id: string): Pick<UnitNodes, 'input' | 'output'> | undefined {
    return this.units.get(id);
  }

  disconnect(): void {
    for (const { output } of this.units.values()) output.disconnect();
  }

  // Disposes the nodes of units that left the chain. Call it once they are out of the signal path.
  prune(chain: readonly EffectUnit[]): void {
    const kept = new Set(chain.map(({ id }) => id));
    for (const [id, nodes] of this.units) {
      if (kept.has(id)) continue;
      nodes.dispose();
      this.units.delete(id);
    }
  }

  readScope(id: string): ClipScope | null {
    return this.units.get(id)?.readScope?.() ?? null;
  }
}
