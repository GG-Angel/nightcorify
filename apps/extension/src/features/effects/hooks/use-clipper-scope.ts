// This hook polls the tab for clipper traces without overlapping requests or polling while the popup is hidden.

import { millisecondsPerSecond } from '@nightcorify/formats/lib/units';
import { warn } from '@nightcorify/ui/lib/log';
import { useEffect, useRef, useState } from 'react';
import type { ClipScope } from '@/domain/clipper-scope-trace';
import { readClipScope } from '@/features/playback/popup/popup-player-client';

const intervalMs = 50;

export function useClipperScope(unitId: string, tabId?: number): ClipScope | null {
  const [scope, setScope] = useState<ClipScope | null>(null);
  const [scopeTabId, setScopeTabId] = useState(tabId);
  const inFlight = useRef<Promise<ClipScope | null> | null>(null);

  if (scopeTabId !== tabId) {
    setScopeTabId(tabId);
    setScope(null);
  }

  useEffect(() => {
    if (tabId === undefined) {
      return;
    }

    const tab = tabId;
    let active = true;
    let generation = 0;
    let failed = false;
    let timer: ReturnType<typeof setTimeout>;

    function schedule() {
      if (active && !document.hidden) {
        timer = setTimeout(() => void sample(), failed ? millisecondsPerSecond : intervalMs);
      }
    }

    const isCurrent = (request: number) => active && request === generation;

    function showScope(next: ClipScope | null) {
      failed = false;
      setScope(next);
    }

    function showFailure(error: unknown) {
      if (!failed) {
        warn('Could not update the clip scope.', error);
      }

      failed = true;
      setScope(null);
    }

    async function readScope(request: number) {
      const pending = readClipScope(tab, unitId);
      inFlight.current = pending;
      try {
        const next = await pending;
        if (isCurrent(request)) {
          showScope(next);
        }
      } catch (error) {
        if (isCurrent(request)) {
          showFailure(error);
        }
      } finally {
        inFlight.current = null;
      }
    }

    async function sample() {
      const request = generation;
      const previous = inFlight.current;
      if (previous === null) {
        await readScope(request);
      } else {
        await previous.then(
          () => undefined,
          () => undefined,
        );
      }
      if (isCurrent(request)) {
        schedule();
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
  }, [tabId, unitId]);

  return scope;
}
