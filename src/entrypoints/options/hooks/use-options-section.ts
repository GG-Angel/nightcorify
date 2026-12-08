import { useSyncExternalStore } from 'react';
import { optionsSections, type OptionsSection } from '../sections/options-sections';

function watchHash(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

const readHash = () => window.location.hash.slice(1);

export function useOptionsSection(): OptionsSection {
  const hash = useSyncExternalStore(watchHash, readHash);
  return optionsSections.find(({ id }) => id === hash) ?? optionsSections[0];
}
