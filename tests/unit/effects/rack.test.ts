import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioRack } from '@/effects/rack';
import { warn } from '@/utils/log';
import { initSettings } from '@/utils/settings';

const register = vi.fn<(context: object, url: string) => Promise<void>>();
const { Node, Shifter, Delay, Reverb, param } = vi.hoisted(() => {
  const param = () => ({ rampTo: vi.fn(), setValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() });

  class Node extends EventTarget {
    readonly outputs = new Set<Node>();
    readonly disconnect = vi.fn(() => this.outputs.clear());
    readonly connect = (next: Node) => {
      this.outputs.add(next);
      return next;
    };
  }
  class Shifter extends Node {
    readonly pitchSemitones = param();
    readonly parameters = new Map([['pitchSemitones', this.pitchSemitones]]);
  }
  class Delay extends Node {
    readonly wet = param();
    readonly delayTime = param();
    readonly feedback = param();
  }
  class Reverb extends Node {
    readonly wet = param();
    ready = Promise.resolve();
    decay: number;

    constructor({ decay }: { decay: number }) {
      super();
      this.decay = decay;
    }
  }
  return { Node, Shifter, Delay, Reverb, param };
});

vi.mock('@soundtouchjs/phase-vocoder-worklet', () => ({
  PhaseVocoderNode: class extends Shifter {
    static register(context: object, url: string) {
      return register(context, url);
    }
  },
}));

vi.mock('tone/build/esm/core/Global.js', () => ({ setContext: vi.fn() }));
vi.mock('tone/build/esm/classes.js', () => ({
  Context: class {
    readonly rawContext: NativeContext;

    constructor({ context }: { context?: NativeContext }) {
      this.rawContext = context ?? new NativeContext();
    }

    get state() {
      return this.rawContext.state;
    }

    get currentTime() {
      return this.rawContext.currentTime;
    }

    on(event: string, callback: () => void) {
      this.rawContext.addEventListener(event, callback);
    }

    resume() {
      return this.rawContext.resume();
    }

    createMediaElementSource(media: HTMLMediaElement) {
      return this.rawContext.createMediaElementSource(media);
    }
  },
  Gain: Node,
  Reverb,
  FeedbackDelay: Delay,
  Filter: class extends Node {
    readonly frequency = { rampTo: vi.fn() };
  },
  Vibrato: class extends Node {
    readonly depth = { rampTo: vi.fn() };
  },
  CrossFade: class extends Node {
    readonly fade = { ...param(), cancelAndHoldAtTime: vi.fn(), linearRampTo: vi.fn() };
    readonly a = new Node().connect(this);
    readonly b = new Node().connect(this);
  },
  connectSeries: (...nodes: (InstanceType<typeof Node> | undefined)[]) => {
    for (let i = 1; i < nodes.length; i++) nodes[i - 1]!.connect(nodes[i]!);
  },
}));
vi.mock('@/utils/log', () => ({ warn: vi.fn() }));

class Source extends Node {
  constructor(readonly mediaElement: HTMLMediaElement) {
    super();
  }
}

class NativeContext extends EventTarget {
  static current: NativeContext;
  state: AudioContextState = 'running';
  readonly currentTime = 0;
  readonly audioWorklet = {};
  readonly destination = new Node();
  readonly sources = new Map<HTMLMediaElement, Source>();
  readonly resume = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  constructor() {
    super();
    NativeContext.current = this;
  }

  createMediaElementSource(media: HTMLMediaElement) {
    if (this.sources.has(media)) throw new Error('Already routed.');
    const source = new Source(media);
    this.sources.set(media, source);
    return source;
  }
}

const processorUrl = 'chrome-extension://nightcorify/effect-processors.js';
const reverbOn = { ...initSettings, reverb: 30 };
const delayOn = { ...initSettings, delay: 50 };
const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

function first<T extends InstanceType<typeof Node>>(
  node: InstanceType<typeof Node>,
  Type: abstract new (...args: never[]) => T,
) {
  const pending = [...node.outputs];
  const seen = new Set<InstanceType<typeof Node>>();
  for (const next of pending) {
    if (seen.has(next)) continue;
    if (next instanceof Type) return next;
    seen.add(next);
    pending.push(...next.outputs);
  }
  throw new Error(`Missing ${Type.name} in the audio route.`);
}

function setup() {
  const refresh = vi.fn();
  const rack = new AudioRack(processorUrl, refresh);
  const context = NativeContext.current;
  const media = {} as HTMLMediaElement;
  const source = () => context.sources.get(media)!;
  return { rack, refresh, context, media, source };
}

beforeEach(() => {
  vi.stubGlobal('AudioContext', NativeContext);
  vi.stubGlobal(
    'AudioParam',
    class {
      cancelAndHoldAtTime() {}
    },
  );
  register.mockReset().mockResolvedValue(undefined);
  vi.mocked(warn).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('routing', () => {
  it('does not capture an unrouted player when its mix is dry', () => {
    const { rack, media, context } = setup();
    expect(rack.apply(media, null, initSettings)).toBe('live');
    expect(context.sources.size).toBe(0);
  });

  it('leaves the source connected when effects turn on or off', () => {
    const { rack, media, source } = setup();
    rack.apply(media, null, delayOn);
    const delay = first(source(), Delay);
    rack.apply(media, null, reverbOn);
    expect(delay.wet.rampTo.mock.lastCall?.[0]).toBe(0);
    expect(source().disconnect).not.toHaveBeenCalled();
    rack.apply(media, null, delayOn);
    expect(delay.wet.rampTo.mock.lastCall?.[0]).toBe(0.5);
    expect(source().disconnect).not.toHaveBeenCalled();
  });

  it('supports reordering the effects without creating a second source', () => {
    const { rack, media, context, source } = setup();
    rack.apply(media, null, delayOn);
    expect(first(first(source(), Delay), Reverb)).toBeInstanceOf(Reverb);
    rack.apply(media, null, { ...delayOn, chain: ['reverb', 'delay', 'tape'] });
    expect(first(first(source(), Reverb), Delay)).toBeInstanceOf(Delay);
    expect(context.sources.size).toBe(1);
  });

  it('leaves the previous media dry on a player change', () => {
    const { rack, media, context, source } = setup();
    rack.apply(media, null, reverbOn);
    rack.apply({} as HTMLMediaElement, null, delayOn);
    expect([...source().outputs]).toEqual([context.destination]);
    expect(context.sources.size).toBe(2);
  });

  it('asks for a gesture before capturing media in a suspended context', () => {
    const { rack, media, context } = setup();
    context.state = 'suspended';
    expect(rack.apply(media, 4, reverbOn)).toBe('gesture');
    expect(context.sources.size).toBe(0);
    expect(register).not.toHaveBeenCalled();
    rack.resume();
    expect(context.resume).toHaveBeenCalledOnce();
  });
});

describe('pitch worklet', () => {
  it('loads once, then changes pitch without reconnecting the source', async () => {
    const { rack, media, refresh, context, source } = setup();
    expect(rack.apply(media, -4, reverbOn)).toBe('loading');
    expect(rack.apply(media, -4, reverbOn)).toBe('loading');
    expect(first(source(), Reverb)).toBeInstanceOf(Reverb);
    await flush();
    expect(register).toHaveBeenCalledExactlyOnceWith(context, processorUrl);
    expect(refresh).toHaveBeenCalledOnce();
    expect(rack.apply(media, -4, reverbOn)).toBe('live');
    const shifter = first(source(), Shifter);
    expect(shifter.pitchSemitones.setValueAtTime.mock.lastCall?.[0]).toBe(-4);
    source().disconnect.mockClear();
    expect(rack.apply(media, -7, delayOn)).toBe('live');
    expect(shifter.pitchSemitones.setValueAtTime.mock.lastCall?.[0]).toBe(-7);
    expect(source().disconnect).not.toHaveBeenCalled();
  });

  it('keeps the other effects playing if the module fails to load', async () => {
    const error = new Error('Blocked');
    register.mockRejectedValue(error);
    const { rack, media, source, refresh } = setup();
    expect(rack.apply(media, 4, reverbOn)).toBe('loading');
    await flush();
    expect(warn).toHaveBeenCalledWith('The pitch processor is unavailable.', error);
    expect(refresh).toHaveBeenCalledOnce();
    expect(rack.apply(media, 4, reverbOn)).toBe('pitch-error');
    expect(first(source(), Reverb)).toBeInstanceOf(Reverb);
  });

  it('removes a stopped pitch worklet from the signal path', async () => {
    const { rack, media, source, context } = setup();
    rack.apply(media, 4, initSettings);
    await flush();
    rack.apply(media, 4, initSettings);
    first(source(), Shifter).dispatchEvent(new Event('processorerror'));
    expect(rack.apply(media, 4, initSettings)).toBe('pitch-error');
    expect([...source().outputs]).toEqual([context.destination]);
  });
});
