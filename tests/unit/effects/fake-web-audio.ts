export interface Target {
  value: number;
  startTime: number;
  timeConstant: number;
}

export const fakeAudio = {
  initialState: 'running' as AudioContextState,
  hasAudioWorklet: true,
  addModule: (_url: string): Promise<void> => Promise.resolve(),
  resume: (): Promise<void> => Promise.resolve(),
  targetCount: 0,
};

const fakeAudioDefaults = { ...fakeAudio };

export class FakeParam {
  readonly targets: Target[] = [];

  constructor(public value = 0) {}

  setTargetAtTime(value: number, startTime: number, timeConstant: number) {
    fakeAudio.targetCount++;
    this.targets.push({ value, startTime, timeConstant });
    this.value = value;
  }
}

type Destination = FakeNode | FakeParam;

export class FakeNode extends EventTarget {
  readonly outputs = new Set<Destination>();
  disconnectCount = 0;

  constructor(readonly context: FakeAudioContext) {
    super();
    context.nodes.push(this);
  }

  connect<T extends Destination>(destination: T): T {
    this.outputs.add(destination);
    return destination;
  }

  disconnect() {
    this.disconnectCount++;
    this.outputs.clear();
  }
}

export class FakeGainNode extends FakeNode {
  readonly gain: FakeParam;

  constructor(context: FakeAudioContext, options: { gain?: number } = {}) {
    super(context);
    this.gain = new FakeParam(options.gain ?? 1);
  }
}

export class FakeDelayNode extends FakeNode {
  readonly maxDelayTime: number;
  readonly delayTime: FakeParam;

  constructor(context: FakeAudioContext, options: { maxDelayTime?: number; delayTime?: number } = {}) {
    super(context);
    this.maxDelayTime = options.maxDelayTime ?? 1;
    this.delayTime = new FakeParam(options.delayTime ?? 0);
  }
}

export class FakeBiquadFilterNode extends FakeNode {
  readonly type: string;
  readonly frequency: FakeParam;
  readonly Q: FakeParam;

  constructor(context: FakeAudioContext, options: { type?: string; frequency?: number; Q?: number } = {}) {
    super(context);
    this.type = options.type ?? 'lowpass';
    this.frequency = new FakeParam(options.frequency ?? 350);
    this.Q = new FakeParam(options.Q ?? 1);
  }
}

export class FakeOscillatorNode extends FakeNode {
  readonly frequency: FakeParam;
  isStarted = false;

  constructor(context: FakeAudioContext, options: { frequency?: number } = {}) {
    super(context);
    this.frequency = new FakeParam(options.frequency ?? 440);
  }

  start() {
    this.isStarted = true;
  }
}

export class FakeAudioBuffer {
  private readonly channels: Float32Array[];

  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
  ) {
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }

  getChannelData(channel: number) {
    const data = this.channels[channel];
    if (!data) throw new RangeError(`No channel ${channel}.`);
    return data;
  }
}

export class FakeConvolverNode extends FakeNode {
  buffer: FakeAudioBuffer | null = null;
}

export class FakeAudioWorkletNode extends FakeNode {
  readonly parameters = new Map([
    ['playbackRate', new FakeParam(1)],
    ['pitchSemitones', new FakeParam(0)],
  ]);

  constructor(
    context: FakeAudioContext,
    readonly name: string,
    readonly options: { outputChannelCount?: number[] } = {},
  ) {
    super(context);
  }
}

export class FakeMediaElementAudioSourceNode extends FakeNode {
  constructor(
    context: FakeAudioContext,
    readonly mediaElement: HTMLMediaElement,
  ) {
    super(context);
  }
}

export class FakeAudioContext extends EventTarget {
  static readonly instances: FakeAudioContext[] = [];

  state: AudioContextState = fakeAudio.initialState;
  currentTime = 0;
  readonly sampleRate = 48_000;
  readonly nodes: FakeNode[] = [];
  readonly destination = new FakeNode(this);
  readonly sources = new Map<HTMLMediaElement, FakeMediaElementAudioSourceNode>();
  readonly buffers: FakeAudioBuffer[] = [];
  readonly addedModules: string[] = [];
  readonly audioWorklet = fakeAudio.hasAudioWorklet
    ? {
        addModule: (url: string) => {
          this.addedModules.push(url);
          return fakeAudio.addModule(url);
        },
      }
    : undefined;
  resumeCount = 0;

  constructor() {
    super();
    FakeAudioContext.instances.push(this);
  }

  static reset() {
    FakeAudioContext.instances.length = 0;
    Object.assign(fakeAudio, fakeAudioDefaults);
  }

  static latest() {
    const context = FakeAudioContext.instances.at(-1);
    if (!context) throw new Error('No AudioContext was created.');
    return context;
  }

  setState(state: AudioContextState) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }

  resume() {
    this.resumeCount++;
    return fakeAudio.resume();
  }

  createMediaElementSource(media: HTMLMediaElement) {
    if (this.sources.has(media)) throw new Error('InvalidStateError: media element already has a source.');
    const source = new FakeMediaElementAudioSourceNode(this, media);
    this.sources.set(media, source);
    return source;
  }

  createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
    const buffer = new FakeAudioBuffer(numberOfChannels, length, sampleRate);
    this.buffers.push(buffer);
    return buffer;
  }
}

export const fakeWebAudioGlobals = {
  AudioContext: FakeAudioContext,
  GainNode: FakeGainNode,
  DelayNode: FakeDelayNode,
  BiquadFilterNode: FakeBiquadFilterNode,
  OscillatorNode: FakeOscillatorNode,
  ConvolverNode: FakeConvolverNode,
  AudioWorkletNode: FakeAudioWorkletNode,
};

export function reachableFrom(start: FakeNode) {
  const seen = new Set<FakeNode>();
  const pending = [start];
  for (let node = pending.pop(); node; node = pending.pop()) {
    for (const output of node.outputs) {
      if (output instanceof FakeNode && !seen.has(output)) {
        seen.add(output);
        pending.push(output);
      }
    }
  }
  return seen;
}

export type Stage = 'shifter' | 'tape' | 'delay' | 'reverb';

function stageOf(node: FakeNode): Stage | undefined {
  if (node instanceof FakeAudioWorkletNode) return 'shifter';
  if (node instanceof FakeBiquadFilterNode) return 'tape';
  if (node instanceof FakeDelayNode && node.maxDelayTime === 1) return 'delay';
  if (node instanceof FakeConvolverNode) return 'reverb';
  return undefined;
}

export function stagesBetween(source: FakeNode, destination: FakeNode): Stage[] {
  const reached = reachableFrom(source);
  if (!reached.has(destination)) throw new Error('The source does not reach the destination.');
  const stages = [...reached].filter((node) => stageOf(node) !== undefined);
  const downstreamCount = (node: FakeNode) =>
    stages.filter((other) => other !== node && reachableFrom(node).has(other)).length;
  return stages
    .toSorted((a, b) => downstreamCount(b) - downstreamCount(a))
    .map((node) => stageOf(node))
    .filter((stage) => stage !== undefined);
}

export function nodesOfType<T extends FakeNode>(source: FakeNode, type: new (...args: never[]) => T): T[] {
  return [...reachableFrom(source)].filter((node): node is T => node instanceof type);
}
