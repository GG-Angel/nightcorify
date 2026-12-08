export const warn = (message: string, ...details: unknown[]): void =>
  console.warn(`[Nightcorify] ${message}`, ...details);
