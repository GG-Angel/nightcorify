import { expect } from '@playwright/test';
import { test as extensionTest } from './extension';

declare const chrome: typeof import('wxt/browser').browser;

interface MeterReading {
  rms: number;
  peakHz: number;
  relativeDb?: number;
  time: number;
}

interface Meter {
  read: (frequency?: number) => Promise<MeterReading | null>;
  expectPeak: (hz: number) => Promise<void>;
  startTracking: () => Promise<void>;
  stopTracking: () => Promise<{ gapMs: number; step: number }>;
}

export const test = extensionTest.extend<{ meter: Meter }>({
  meter: async ({ mediaTab, popup }, use) => {
    await popup.evaluate(async (id) => {
      await chrome.scripting.executeScript({
        target: { tabId: id },
        func: () => {
          let analyser: AnalyserNode | undefined;
          const connect = AudioNode.prototype.connect;
          AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
            if (args[0] instanceof AudioDestinationNode && this.context instanceof AudioContext) {
              if (!analyser) {
                analyser = this.context.createAnalyser();
                analyser.fftSize = 8192;
                analyser.smoothingTimeConstant = 0;
                Reflect.apply(connect, analyser, [args[0]]);
              }
              args[0] = analyser;
            }
            return Reflect.apply(connect, this, args);
          };
          Reflect.set(globalThis, Symbol.for('nightcorify.testMeter'), (frequency?: number): MeterReading | null => {
            if (!analyser) return null;
            const spectrum = new Float32Array(analyser.frequencyBinCount);
            analyser.getFloatFrequencyData(spectrum);
            let peak = 0;
            for (let i = 1; i < spectrum.length; i++) if (spectrum[i]! > spectrum[peak]!) peak = i;
            const pcm = new Float32Array(analyser.fftSize);
            analyser.getFloatTimeDomainData(pcm);
            const binHz = analyser.context.sampleRate / analyser.fftSize;
            return {
              rms: Math.sqrt(pcm.reduce((sum, sample) => sum + sample ** 2, 0) / pcm.length),
              peakHz: peak * binHz,
              relativeDb:
                frequency === undefined ? undefined : spectrum[Math.round(frequency / binHz)]! - spectrum[peak]!,
              time: analyser.context.currentTime,
            };
          });
          let timer: ReturnType<typeof setInterval>;
          let gapMs = 0;
          let step = 0;
          Reflect.set(globalThis, Symbol.for('nightcorify.testTransitions'), (start: boolean) => {
            if (!start) {
              clearInterval(timer);
              return { gapMs, step };
            }
            if (!analyser) throw new Error('No audio to track.');
            gapMs = 0;
            step = 0;
            const node = analyser;
            const pcm = new Float32Array(node.fftSize);
            const startedAt = node.context.currentTime;
            timer = setInterval(() => {
              node.getFloatTimeDomainData(pcm);
              let silent = 0;
              const from = pcm.length - Math.floor((node.context.currentTime - startedAt) * node.context.sampleRate);
              for (let i = Math.max(1, from); i < pcm.length; i++) {
                silent = Math.abs(pcm[i]!) < 0.001 ? silent + 1 : 0;
                gapMs = Math.max(gapMs, (silent * 1000) / node.context.sampleRate);
                step = Math.max(step, Math.abs(pcm[i]! - pcm[i - 1]!));
              }
            }, 25);
            return { gapMs, step };
          });
        },
      });
    }, mediaTab.tabId);
    const read = (frequency?: number) =>
      popup.evaluate(
        async ({ id, frequency }): Promise<MeterReading | null> => {
          const [injection] = await chrome.scripting.executeScript({
            target: { tabId: id },
            func: (hz: number | null): MeterReading | null =>
              Reflect.get(globalThis, Symbol.for('nightcorify.testMeter'))(hz ?? undefined),
            args: [frequency ?? null],
          });
          return injection?.result ?? null;
        },
        { id: mediaTab.tabId, frequency },
      );
    const expectPeak = (hz: number) =>
      expect
        .poll(async () => {
          const reading = await read();
          return reading && reading.rms > 0.02 ? Math.abs(reading.peakHz - hz) : Infinity;
        })
        .toBeLessThan(9);
    const track = (start: boolean) =>
      popup.evaluate(
        async ({ id, start }): Promise<{ gapMs: number; step: number }> => {
          const [injection] = await chrome.scripting.executeScript({
            target: { tabId: id },
            func: (start: boolean) => Reflect.get(globalThis, Symbol.for('nightcorify.testTransitions'))(start),
            args: [start],
          });
          if (!injection?.result) throw new Error('No transition measurements.');
          return injection.result;
        },
        { id: mediaTab.tabId, start },
      );
    await use({
      read,
      expectPeak,
      startTracking: async () => {
        await track(true);
      },
      stopTracking: () => track(false),
    });
  },
});
