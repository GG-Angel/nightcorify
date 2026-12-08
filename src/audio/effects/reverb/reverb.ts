import { Reverb, type Context } from 'tone/build/esm/classes.js';
import type { Settings } from '@/domain/mix-settings';
import { warn } from '@/lib/log';
import { percentPerUnit } from '@/lib/units';
import { glide } from '../audio-param-automation';

export class ReverbEffect {
  readonly node: Reverb;
  private wet: number | undefined;

  constructor(context: Context, decay: number) {
    this.node = new Reverb({ context, decay, wet: 0 });
  }

  tune(settings: Settings): void {
    const wet = settings.reverb / percentPerUnit;
    const decayChanged = wet > 0 && this.node.decay !== settings.reverbDecay;
    if (decayChanged) this.node.decay = settings.reverbDecay;
    if (!decayChanged && wet === this.wet) return;
    this.wet = wet;
    if (wet === 0) glide(this.node.wet, 0);

    const ready = this.node.ready;
    void ready.then(
      () => {
        if (this.node.ready === ready && this.wet === wet) glide(this.node.wet, wet);
      },
      (error: unknown) => warn('The reverb could not be generated.', error),
    );
  }
}
