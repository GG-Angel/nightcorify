import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioRack } from '@/audio/rack/rack';
import { initSettings } from '@/model/settings';

const { Node, Distortion, CrossFade, Reverb, Shaper, param } = vi.hoisted(() => {
  const param = () => ({
    rampTo: vi.fn(),
    setRampPoint: vi.fn().mockReturnThis(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });

  class Node extends EventTarget {
    readonly outputs = new Set<Node>();
    readonly disconnect = vi.fn((next?: Node) => {
      if (next) this.outputs.delete(next);
      else this.outputs.clear();
    });
    readonly connect = (next: Node) => {
      this.outputs.add(next);
      return next;
    };
  }
  class Shaper extends Node {
    curve?: Float32Array;
  }
  class Distortion extends Node {
    distortion = 0.4;
  }
  class CrossFade extends Node {
    readonly fade = param();
    readonly a = new Node().connect(this);
    readonly b = new Node().connect(this);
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
  return { Node, Distortion, CrossFade, Reverb, Shaper, param };
});

vi.mock('tone/build/esm/core/Global.js', () => ({ setContext: vi.fn() }));
vi.mock('tone/build/esm/classes.js', () => ({
  Context: class {
    readonly rawContext = new NativeContext();

    get state() {
      return this.rawContext.state;
    }

    on(event: string, callback: () => void) {
      this.rawContext.addEventListener(event, callback);
    }

    resume() {
      return this.rawContext.resume();
    }

    immediate() {
      return Date.now() / 1000;
    }

    createMediaElementSource(media: HTMLMediaElement) {
      return this.rawContext.createMediaElementSource(media);
    }
  },
  Gain: class extends Node {
    readonly gain = param();
  },
  Distortion,
  Reverb,
  Filter: class extends Node {
    readonly frequency = { rampTo: vi.fn() };
  },
  Vibrato: class extends Node {
    readonly depth = { rampTo: vi.fn() };
  },
  CrossFade,
  connectSeries: (...nodes: (InstanceType<typeof Node> | undefined)[]) => {
    for (let i = 1; i < nodes.length; i++) nodes[i - 1]!.connect(nodes[i]!);
  },
}));
vi.mock('@/lib/log', () => ({ warn: vi.fn() }));

class Source extends Node {
  constructor(readonly mediaElement: HTMLMediaElement) {
    super();
  }
}

class NativeContext extends EventTarget {
  static current: NativeContext;
  state: AudioContextState = 'running';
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

  createWaveShaper() {
    return new Shaper();
  }
}

const reverbOn = { ...initSettings, reverb: 30 };
const distortionOn = { ...initSettings, distortionMix: 50 };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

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
  const rack = new AudioRack(vi.fn());
  const context = NativeContext.current;
  const media = {} as HTMLMediaElement;
  const source = () => context.sources.get(media)!;
  return { rack, context, media, source };
}

describe('routing', () => {
  it('ignores a saved Pitch Shift on Firefox and still routes other active effects', () => {
    vi.stubEnv('FIREFOX', 'true');
    const nativeContext = vi.fn(class extends NativeContext {});
    vi.stubGlobal('AudioContext', nativeContext);
    const { rack, media, context, source } = setup();
    expect(nativeContext).not.toHaveBeenCalled();
    const pitchOnly = { ...initSettings, pitchShift: -3 };
    context.state = 'suspended';
    expect(rack.apply(media, pitchOnly)).toBe('live');
    expect(context.sources.size).toBe(0);

    context.state = 'running';
    expect(rack.apply(media, { ...distortionOn, pitchShift: -3 })).toBe('live');
    expect(first(first(source(), Distortion), CrossFade).fade.rampTo).toHaveBeenLastCalledWith(0.5, 0.05);
    expect(rack.apply(media, pitchOnly)).toBe('live');
    expect([...source().outputs]).toEqual([context.destination]);
  });

  it('does not capture an unrouted player or require a gesture for a dry mix', () => {
    const { rack, media, context } = setup();
    context.state = 'suspended';
    expect(rack.apply(media, initSettings)).toBe('live');
    expect(context.sources.size).toBe(0);
  });

  it('leaves the source connected when effects turn on or off', () => {
    const { rack, media, source } = setup();
    rack.apply(media, distortionOn);
    const mix = first(first(source(), Distortion), CrossFade);
    rack.apply(media, reverbOn);
    expect(mix.fade.rampTo.mock.lastCall?.[0]).toBe(0);
    expect(source().disconnect).not.toHaveBeenCalled();
    rack.apply(media, distortionOn);
    expect(mix.fade.rampTo.mock.lastCall?.[0]).toBe(0.5);
    expect(source().disconnect).not.toHaveBeenCalled();
  });

  it('supports reordering the effects without creating a second source', () => {
    const { rack, media, context, source } = setup();
    rack.apply(media, distortionOn);
    expect(first(first(source(), Distortion), Reverb)).toBeInstanceOf(Reverb);
    rack.apply(media, { ...distortionOn, chain: ['reverb', 'distortion', 'tape', 'pitch', 'eq', 'clipper'] });
    expect(first(first(source(), Reverb), Distortion)).toBeInstanceOf(Distortion);
    expect(context.sources.size).toBe(1);
  });

  it('disconnects the clipper after bypass even while another effect stays active', () => {
    vi.useFakeTimers({ now: 0 });
    const { rack, media, source } = setup();
    const clipping = { ...distortionOn, clipperEnabled: true };
    rack.apply(media, clipping);
    const shaper = first(source(), Shaper);

    rack.apply(media, distortionOn);
    expect(first(source(), Shaper)).toBe(shaper);
    rack.apply(media, clipping);
    vi.advanceTimersByTime(50);
    expect(first(source(), Shaper)).toBe(shaper);

    rack.apply(media, distortionOn);
    vi.advanceTimersByTime(50);
    expect(() => first(source(), Shaper)).toThrow('Missing Shaper');
    expect(first(source(), Distortion)).toBeInstanceOf(Distortion);
    expect(source().disconnect).not.toHaveBeenCalled();

    rack.apply(media, clipping);
    expect(first(source(), Shaper)).toBe(shaper);
  });

  it('leaves the previous media dry on a player change', () => {
    const { rack, media, context, source } = setup();
    rack.apply(media, reverbOn);
    rack.apply({} as HTMLMediaElement, distortionOn);
    expect([...source().outputs]).toEqual([context.destination]);
    expect(context.sources.size).toBe(2);
  });

  it('asks for a gesture before capturing media in a suspended context', () => {
    const { rack, media, context } = setup();
    context.state = 'suspended';
    expect(rack.apply(media, reverbOn)).toBe('gesture');
    expect(context.sources.size).toBe(0);
    rack.resume();
    expect(context.resume).toHaveBeenCalledOnce();
  });
});
