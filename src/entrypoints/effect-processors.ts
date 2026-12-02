import { SoundTouchProcessorBase, STANDARD_PARAMETER_DESCRIPTORS } from '@soundtouchjs/worklet-base';
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';

// AudioWorkletGlobalScope is not in TypeScript's DOM lib.
declare global {
  class AudioWorkletProcessor {
    readonly port: MessagePort;
  }
  const sampleRate: number;
  function registerProcessor(
    name: string,
    processor: new (options?: AudioWorkletNodeOptions) => AudioWorkletProcessor,
  ): void;
}

export default defineUnlistedScript(() => {
  class SoundTouchProcessor extends SoundTouchProcessorBase {
    static get parameterDescriptors() {
      return STANDARD_PARAMETER_DESCRIPTORS;
    }

    constructor() {
      super('[Nightcorify]', { sampleRate, sampleBufferType: 'circular' });
    }

    protected override extractSamples(
      left: Float32Array,
      right: Float32Array,
      frameCount: number,
      toExtract: number,
      parameters: Record<string, Float32Array>,
    ) {
      // SoundTouch emits output in bursts; padding a short block with zeros pops, and keeps the buffer
      // too low to ever catch up. Waiting for a full block costs one block of silence instead.
      return super.extractSamples(left, right, frameCount, toExtract < frameCount ? 0 : toExtract, parameters);
    }

    protected onProcessComplete() {}
  }

  registerProcessor('soundtouch-processor', SoundTouchProcessor);
});
