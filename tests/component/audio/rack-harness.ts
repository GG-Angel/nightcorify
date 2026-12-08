import { Context, connectSeries } from 'tone/build/esm/classes.js';
import { EffectChain } from '@/audio/rack/effect-chain';
import { AudioRack } from '@/audio/rack/audio-rack';
import { initSettings, type Settings } from '@/domain/mix-settings';
import type { Phase } from '@/domain/player-state';

const sampleRate = 48000;
const makeContext = () => new OfflineAudioContext(1, sampleRate, sampleRate);
// Offline renders are read whole, so nothing waits on a refresh.
const skipRefresh = () => undefined;

function tone(context: OfflineAudioContext, frequency: number, until = 1) {
  const buffer = context.createBuffer(1, Math.round(until * sampleRate), sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 0.2 * Math.sin((2 * Math.PI * frequency * i) / sampleRate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.start();
  return source;
}

async function render(
  context: OfflineAudioContext,
  changes: readonly { at: number; apply: () => void | Promise<void> }[],
) {
  const pauses = changes.map(({ at, apply }) =>
    context.suspend(at).then(async () => {
      await apply();
      await context.resume();
    }),
  );
  const [output] = await Promise.all([context.startRendering(), ...pauses]);
  return Array.from(output.getChannelData(0));
}

export interface RackRender {
  samples: number[];
  captured: number[];
  phases: Phase[];
  dryWhileSuspended: Phase;
  wetWhileSuspended: Phase;
  capturedWhileSuspended: number;
}

export async function renderRack(
  initial: Partial<Settings>,
  changes: readonly { at: number; settings: Partial<Settings>; media?: 0 | 1 }[] = [],
): Promise<RackRender> {
  const context = makeContext();
  const players = [new Audio(), new Audio()] as const;
  const captured: number[] = [];
  const rack = new AudioRack(skipRefresh, {
    context,
    createSource(mediaElement) {
      const index = players.indexOf(mediaElement);
      captured.push(index);
      return Object.assign(tone(context, index === 0 ? 500 : 1000), { mediaElement });
    },
  });

  const dryWhileSuspended = rack.apply(players[0], initSettings);
  const wetWhileSuspended = rack.apply(players[0], { ...initSettings, ...initial });
  const capturedWhileSuspended = captured.length;
  const apply = (settings: Partial<Settings>, media: 0 | 1) => {
    Object.defineProperty(context, 'state', { value: 'running', configurable: true });
    try {
      return rack.apply(players[media], { ...initSettings, ...settings });
    } finally {
      Reflect.deleteProperty(context, 'state');
    }
  };
  const phases: Phase[] = [];
  phases.push(apply(initial, 0));
  const samples = await render(
    context,
    changes.map(({ at, settings, media = 0 }) => ({
      at,
      apply: () => {
        phases.push(apply(settings, media));
      },
    })),
  );
  return { samples, captured, phases, dryWhileSuspended, wetWhileSuspended, capturedWhileSuspended };
}

export async function renderReverb(scenario: 'tail' | 'toggle'): Promise<number[]> {
  const audio = makeContext();
  const context = new Context({ context: audio, clockSource: 'offline', lookAhead: 0 });
  const decay = 0.5;
  const chain = new EffectChain(context, decay, skipRefresh);
  const reverb = chain.output.reverb;
  if (!('ready' in reverb)) throw new Error('Expected reverb output.');
  await reverb.ready;

  const wet = { ...initSettings, reverb: scenario === 'tail' ? 100 : 30, reverbDecay: decay };
  const dry = { ...wet, reverb: 0 };
  connectSeries(tone(audio, 500, scenario === 'tail' ? 0.256 : 1), chain.input.reverb);
  reverb.connect(audio.destination);
  chain.tune(wet);
  await Promise.resolve();
  return render(
    audio,
    scenario === 'tail'
      ? []
      : [
          { at: 0.256, apply: () => chain.tune(dry) },
          { at: 0.512, apply: () => chain.tune(wet) },
        ],
  );
}
