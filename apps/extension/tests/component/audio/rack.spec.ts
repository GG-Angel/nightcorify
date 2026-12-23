import { fileURLToPath } from 'node:url';
import {
  type ClipperUnit,
  type DistortionUnit,
  type EqUnit,
  unitDefaults,
} from '@nightcorify/formats/domain/mix-settings';
import { expect, test as playwright } from '@playwright/test';
import { build } from 'vite';

declare const rackHarness: typeof import('./rack-harness');

let rackScript: Promise<string> | undefined;

async function bundleRackHarness() {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    resolve: { alias: { '@': fileURLToPath(new URL('../../../src', import.meta.url)) } },
    build: {
      write: false,
      lib: {
        entry: fileURLToPath(new URL('./rack-harness.ts', import.meta.url)),
        name: 'rackHarness',
        formats: ['iife'],
      },
    },
  });
  const bundle = Array.isArray(result) ? result[0] : result;
  if (!bundle || !('output' in bundle)) {
    throw new Error('Expected one audio test bundle.');
  }

  const script = bundle.output.find((file) => file.type === 'chunk');
  if (!script) {
    throw new Error('Missing audio test bundle.');
  }

  return script.code;
}

const test = playwright.extend<{ loadRack: undefined }>({
  loadRack: [
    async ({ page }, use) => {
      rackScript ??= bundleRackHarness();
      await page.addScriptTag({ content: await rackScript });
      await use(undefined);
    },
    { auto: true },
  ],
});

test.use({ channel: 'chrome' });

const sampleRate = 48000;
const windowAt = (samples: number[], start: number, end: number) => samples.slice(start * sampleRate, end * sampleRate);
const peak = (samples: number[]) => Math.max(...samples.map(Math.abs));
const rms = (samples: number[]) => Math.sqrt(samples.reduce((sum, value) => sum + value ** 2, 0) / samples.length);
function longestGapSeconds(samples: number[]) {
  let gap = 0;
  let longest = 0;
  for (const value of samples) {
    gap = Math.abs(value) < 0.001 ? gap + 1 : 0;
    longest = Math.max(longest, gap);
  }
  return longest / sampleRate;
}

const distortion = (settings: Partial<DistortionUnit> = {}): DistortionUnit => ({
  ...unitDefaults.distortion,
  id: 'distortion-1',
  on: true,
  ...settings,
});
const eq = (settings: Partial<EqUnit> = {}): EqUnit => ({ ...unitDefaults.eq, id: 'eq-1', on: true, ...settings });
const clipper = (settings: Partial<ClipperUnit> = {}): ClipperUnit => ({
  ...unitDefaults.clipper,
  id: 'clipper-1',
  on: true,
  ...settings,
});
const highBoost = (gain: number, frequency = 100) => eq({ high: { ...unitDefaults.eq.high, frequency, gain } });

function amplitude(samples: number[], frequency: number) {
  let real = 0;
  let imaginary = 0;
  for (const [i, value] of samples.entries()) {
    const phase = (2 * Math.PI * frequency * i) / sampleRate;
    real += value * Math.cos(phase);
    imaginary += value * Math.sin(phase);
  }
  return (2 * Math.hypot(real, imaginary)) / samples.length;
}

test('requires a gesture only for wet playback and returns the original signal on bypass', async ({ page }) => {
  const wet = [distortion({ mix: 100 })];
  const result = await page.evaluate(
    (chains) =>
      rackHarness.renderRack(chains.wet, [
        { at: 0.256, chain: chains.off },
        { at: 0.512, chain: chains.wet },
      ]),
    { wet, off: [distortion({ mix: 100, on: false })] },
  );
  expect(result.dryWhileSuspended).toBe('live');
  expect(result.wetWhileSuspended).toBe('gesture');
  expect(result.capturedWhileSuspended).toBe(0);
  expect(result.phases).toEqual(['live', 'live', 'live']);
  expect(result.captured).toEqual([0]);
  expect(amplitude(windowAt(result.samples, 0.15, 0.25), 1500)).toBeGreaterThan(0.005);
  const dry = windowAt(result.samples, 0.35, 0.45);
  expect(amplitude(dry, 500)).toBeCloseTo(0.2, 3);
  expect(amplitude(dry, 1500)).toBeLessThan(0.001);
  expect(amplitude(windowAt(result.samples, 0.65, 0.75), 1500)).toBeGreaterThan(0.005);
  expect(longestGapSeconds(windowAt(result.samples, 0.15, 0.75))).toBeLessThan(0.02);
});

test('changes signal order without recapturing media', async ({ page }) => {
  const boost = highBoost(12);
  const clip = clipper({ drive: 0, ceiling: -6 });
  const { samples, captured } = await page.evaluate(
    (chains) => rackHarness.renderRack(chains.clipAfterEq, [{ at: 0.256, chain: chains.eqAfterClip }]),
    { clipAfterEq: [boost, clip], eqAfterClip: [clip, boost] },
  );
  const clipAfterEq = windowAt(samples, 0.15, 0.25);
  expect(Math.max(...clipAfterEq)).toBeCloseTo(0.501, 2);
  expect(Math.min(...clipAfterEq)).toBeCloseTo(-0.501, 2);
  expect(peak(windowAt(samples, 0.35, 0.45))).toBeGreaterThan(0.7);
  expect(captured).toEqual([0]);
});

test('runs copies of one effect in series and drops a removed unit', async ({ page }) => {
  const boost = highBoost(12);
  const gentle = clipper({ drive: 0, ceiling: -6 });
  const hard = clipper({ id: 'clipper-2', drive: 0, ceiling: -12 });
  const { samples, captured } = await page.evaluate(
    (chains) => rackHarness.renderRack(chains.both, [{ at: 0.256, chain: chains.removed }]),
    { both: [boost, gentle, hard], removed: [boost, gentle] },
  );
  expect(peak(windowAt(samples, 0.15, 0.25))).toBeCloseTo(0.251, 2);
  expect(peak(windowAt(samples, 0.35, 0.45))).toBeCloseTo(0.501, 2);
  expect(captured).toEqual([0]);
});

test('returns the previous media to the dry output when another player takes over', async ({ page }) => {
  const { samples, captured } = await page.evaluate(
    (chain) => rackHarness.renderRack(chain, [{ at: 0.256, media: 1, chain }]),
    [distortion({ mix: 100 })],
  );
  const switched = windowAt(samples, 0.35, 0.45);
  expect(amplitude(switched, 500)).toBeCloseTo(0.2, 3);
  expect(amplitude(switched, 1500)).toBeLessThan(0.001);
  expect(amplitude(switched, 3000)).toBeGreaterThan(0.005);
  expect(captured).toEqual([0, 1]);
});

test('bypasses and restores clipping while the rack stays on', async ({ page }) => {
  const active = [eq(), clipper({ drive: 24, ceiling: -6 })];
  const { samples, captured } = await page.evaluate(
    (chains) =>
      rackHarness.renderRack(chains.active, [
        { at: 0.256, chain: chains.unclipped },
        { at: 0.512, chain: chains.active },
      ]),
    { active, unclipped: [eq(), clipper({ drive: 24, ceiling: -6, on: false })] },
  );
  expect(peak(windowAt(samples, 0.15, 0.25))).toBeCloseTo(0.501, 2);
  expect(peak(windowAt(samples, 0.35, 0.45))).toBeCloseTo(0.2, 3);
  expect(peak(windowAt(samples, 0.65, 0.75))).toBeCloseTo(0.501, 2);
  expect(captured).toEqual([0]);
});

test('distortion preamp increases harmonics, and lowering tone attenuates them', async ({ page }) => {
  const wet = { mix: 100, drive: 0, tone: 8 };
  const boosted = { ...wet, preamp: 24 };
  const { samples } = await page.evaluate(
    (chains) =>
      rackHarness.renderRack(chains.wet, [
        { at: 0.256, chain: chains.boosted },
        { at: 0.512, chain: chains.filtered },
        { at: 0.768, chain: chains.off },
      ]),
    {
      wet: [distortion(wet)],
      boosted: [distortion(boosted)],
      filtered: [distortion({ ...boosted, tone: 0.5 })],
      off: [distortion({ ...boosted, on: false })],
    },
  );
  const unity = amplitude(windowAt(samples, 0.15, 0.25), 1500);
  const bright = amplitude(windowAt(samples, 0.4, 0.5), 1500);
  const filtered = amplitude(windowAt(samples, 0.65, 0.75), 1500);
  expect(bright).toBeGreaterThan(Math.max(unity * 4, 0.005));
  expect(filtered).toBeLessThan(bright / 3);
  expect(amplitude(windowAt(samples, 0.85, 0.95), 500)).toBeCloseTo(0.2, 3);
});

test('a high shelf boosts or cuts a tone above its cutoff by the requested gain', async ({ page }) => {
  for (const gain of [-6, 6]) {
    const { samples } = await page.evaluate((chain) => rackHarness.renderRack(chain), [highBoost(gain, 50)]);
    const measured = amplitude(windowAt(samples, 0.15, 0.25), 500);
    expect(20 * Math.log10(measured / 0.2)).toBeCloseTo(gain, 1);
  }
});

test('reverb has a tail after the input ends and fades back to silence', async ({ page }) => {
  const samples = await page.evaluate(() => rackHarness.renderReverb('tail'));
  expect(rms(windowAt(samples, 0.3, 0.4))).toBeGreaterThan(0.003);
  expect(rms(windowAt(samples, 0.85, 0.95))).toBeLessThan(0.0001);
});

test('toggling reverb does not introduce pops or gaps', async ({ page }) => {
  const samples = await page.evaluate(() => rackHarness.renderReverb('toggle'));
  expect(amplitude(windowAt(samples, 0.4, 0.5), 500)).toBeCloseTo(0.2, 3);
  for (const at of [0.256, 0.512]) {
    const transition = windowAt(samples, at - 0.01, at + 0.07);
    const steps = transition.flatMap((value, i) => {
      const previous = transition[i - 1];
      return previous === undefined ? [] : [Math.abs(value - previous)];
    });
    expect(peak(steps)).toBeLessThan(0.06);
    expect(longestGapSeconds(transition)).toBeLessThan(0.02);
  }
});
