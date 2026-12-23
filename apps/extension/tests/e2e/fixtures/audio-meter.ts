import { expect, type Page } from '@playwright/test';
import { type ExtensionTest, test as extensionTest } from './extension';

declare const chrome: typeof import('wxt/browser').browser;

export async function withoutNativeHold(popup: Page, tabId: number): Promise<void> {
  await popup.evaluate(async (targetTabId) => {
    await chrome.scripting.executeScript({
      target: { tabId: targetTabId },
      func: () => {
        Object.defineProperty(AudioParam.prototype, 'cancelAndHoldAtTime', { value: undefined });
      },
    });
  }, tabId);
}

interface MeterFixtures {
  meter: { expectPeak: (hz: number) => Promise<void> };
}

export const test: ExtensionTest<MeterFixtures> = extensionTest.extend<MeterFixtures>({
  meter: async ({ mediaTab, popup }, use) => {
    await popup.evaluate(async (tabId) => {
      await chrome.scripting.executeScript({
        target: { tabId },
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
          // The helpers live inside this function because only its body is injected into the tab.
          function loudestBin(meter: AnalyserNode) {
            const spectrum = new Float32Array(meter.frequencyBinCount);
            meter.getFloatFrequencyData(spectrum);
            let peak = 0;
            let max = -Infinity;
            for (const [index, magnitude] of spectrum.entries()) {
              if (magnitude > max) {
                peak = index;
                max = magnitude;
              }
            }
            return peak;
          }
          function rootMeanSquare(meter: AnalyserNode) {
            const pcm = new Float32Array(meter.fftSize);
            meter.getFloatTimeDomainData(pcm);
            return Math.sqrt(pcm.reduce((sum, sample) => sum + sample ** 2, 0) / pcm.length);
          }
          Reflect.set(globalThis, Symbol.for('nightcorify.testPeak'), () => {
            if (!analyser || rootMeanSquare(analyser) <= 0.02) {
              return null;
            }

            return (loudestBin(analyser) * analyser.context.sampleRate) / analyser.fftSize;
          });
        },
      });
    }, mediaTab.tabId);
    await use({
      expectPeak: (hz) =>
        expect
          .poll(async () => {
            const peak = await popup.evaluate(async (tabId) => {
              const [injection] = await chrome.scripting.executeScript({
                target: { tabId },
                func: (): number | null => Reflect.get(globalThis, Symbol.for('nightcorify.testPeak'))(),
              });
              return injection?.result ?? null;
            }, mediaTab.tabId);
            return peak === null ? Infinity : Math.abs(peak - hz);
          })
          .toBeLessThan(9),
    });
  },
});
