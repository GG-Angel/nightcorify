// The audio rack and clipper scope use the same sample count and trace format.

export const scopePoints = 128;
export interface ClipScope {
  input: number[];
  output: number[];
}
