declare module 'signalsmith-stretch' {
  interface StretchNode extends AudioWorkletNode {
    schedule(options: { active?: boolean; semitones: number }): Promise<void>;
    latency(): Promise<number>;
  }

  const createStretch: {
    (context: AudioContext): Promise<StretchNode>;
    moduleUrl: string;
  };
  export default createStretch;
}
