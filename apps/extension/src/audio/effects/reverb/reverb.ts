import type { ReverbUnit } from '@nightcorify/formats/domain/mix-settings';
import { percentPerUnit } from '@nightcorify/formats/lib/units';
import { warn } from '@nightcorify/ui/lib/log';
import { type Context, Reverb } from 'tone/build/esm/classes.js';
import { glide } from '../audio-param-automation';

export class ReverbEffect {
  readonly node: Reverb;
  private wet: number | undefined;

  constructor(context: Context, decay: number) {
    this.node = new Reverb({ context, decay, wet: 0 });
  }

  tune({ on, mix, decay }: ReverbUnit): void {
    const wet = on ? mix / percentPerUnit : 0;
    const decayChanged = wet > 0 && this.node.decay !== decay;
    if (decayChanged) {
      this.node.decay = decay;
    }

    if (!decayChanged && wet === this.wet) {
      return;
    }

    this.wet = wet;
    if (wet === 0) {
      glide(this.node.wet, 0);
    }

    const ready = this.node.ready;
    void ready.then(
      () => {
        if (this.node.ready === ready && this.wet === wet) {
          glide(this.node.wet, wet);
        }
      },
      (error: unknown) => warn('The reverb could not be generated.', error),
    );
  }

  dispose(): void {
    this.node.dispose();
  }
}
