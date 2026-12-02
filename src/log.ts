export const warn = (message: string, ...details: unknown[]) =>
  console.warn(`[Nightcorify] ${message}`, ...details);
