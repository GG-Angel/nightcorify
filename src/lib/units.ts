export const bytesPerMegabyte: number = 1024 * 1024;
export const millisecondsPerSecond = 1000;
export const hertzPerKilohertz = 1000;
export const percentPerUnit = 100;
export const semitonesPerOctave = 12;

const amplitudeDbFactor = 20;
export const dbToAmplitude = (db: number): number => 10 ** (db / amplitudeDbFactor);
export const amplitudeToDb = (amplitude: number): number => amplitudeDbFactor * Math.log10(amplitude);
