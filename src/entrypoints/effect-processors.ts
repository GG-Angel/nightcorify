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

  // Full noise is uniform hiss at about -25 dBFS RMS.
  const maxHiss = 0.1;

  // Bit crushing, sample-and-hold downsampling, and hiss. Parameters: bits, rate in kHz, noise from 0 to 1.
  class LofiProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [
        { name: 'bits', defaultValue: 16, minValue: 1, maxValue: 16, automationRate: 'k-rate' },
        { name: 'rate', defaultValue: 44, minValue: 1, maxValue: 192, automationRate: 'k-rate' },
        { name: 'noise', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      ];
    }

    private holdPhase = 1;
    private readonly heldSamples: number[] = [];

    process([input = []]: Float32Array[][], [output = []]: Float32Array[][], parameters: Record<string, Float32Array>) {
      const quantum = 2 ** (1 - (parameters.bits?.[0] ?? 16));
      const holdAdvance = ((parameters.rate?.[0] ?? 44) * 1000) / sampleRate;
      // Paused media feeds silence, or a reverb tail that fades below -80 dBFS; hiss would play over a stopped player.
      const isPlaying = input.some((channel) => channel.some((sample) => Math.abs(sample) > 1e-4));
      const hiss = isPlaying ? maxHiss * (parameters.noise?.[0] ?? 0) : 0;
      const frameCount = output[0]?.length ?? 0;
      for (let frame = 0; frame < frameCount; frame++) {
        this.holdPhase += holdAdvance;
        const takesSample = this.holdPhase >= 1;
        if (takesSample) this.holdPhase %= 1;
        output.forEach((outputChannel, channel) => {
          const source = input[channel] ?? input[0];
          if (takesSample) this.heldSamples[channel] = Math.round((source?.[frame] ?? 0) / quantum) * quantum;
          outputChannel[frame] = (this.heldSamples[channel] ?? 0) + hiss * (Math.random() * 2 - 1);
        });
      }
      return true;
    }
  }

  registerProcessor('lofi-processor', LofiProcessor);
});
