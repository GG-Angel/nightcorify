// This hook polls the tab for clipper traces without overlapping requests or polling while the popup is hidden.

import { useEffect, useRef, useState } from 'react';
import type { ClipScope } from '@/domain/clipper-scope-trace';
import { readClipScope } from '@/features/playback/popup/popup-player-client';
import { warn } from '@/lib/log';
import { millisecondsPerSecond } from '@/lib/units';

const intervalMs = 50;

export function useClipperScope(tabId?: number) {
  const [scope, setScope] = useState<ClipScope | null>(null);
  const [scopeTabId, setScopeTabId] = useState(tabId);
  const inFlight = useRef<Promise<ClipScope | null> | null>(null);

  if (scopeTabId !== tabId) {
    setScopeTabId(tabId);
    setScope(null);
  }

  useEffect(() => {
    if (tabId === undefined) return;
    const tab = tabId;
    let active = true;
    let generation = 0;
    let failed = false;
    let timer: ReturnType<typeof setTimeout>;

    function schedule() {
      if (active && !document.hidden)
        timer = setTimeout(() => void sample(), failed ? millisecondsPerSecond : intervalMs);
    }

    async function sample() {
      const request = generation;
      const previous = inFlight.current;
      if (previous !== null) {
        await previous.then(
          () => undefined,
          () => undefined,
        );
        if (active && request === generation) schedule();
        return;
      }

      const pending = readClipScope(tab);
      inFlight.current = pending;
      try {
        const next = await pending;
        if (active && request === generation) {
          failed = false;
          setScope(next);
        }
      } catch (error) {
        if (active && request === generation) {
          if (!failed) warn('Could not update the clip scope.', error);
          failed = true;
          setScope(null);
        }
      } finally {
        inFlight.current = null;
        if (active && request === generation) schedule();
      }
    }

    function refresh() {
      generation++;
      failed = false;
      clearTimeout(timer);
      setScope(null);
      schedule();
    }
    function stop() {
      active = false;
      clearTimeout(timer);
    }
    schedule();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pagehide', stop);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pagehide', stop);
    };
  }, [tabId]);

  return scope;
}
