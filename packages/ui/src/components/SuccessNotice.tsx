import { type Dispatch, type JSX, type ReactNode, type SetStateAction, useEffect, useState } from 'react';
import { StatusLight } from './StatusLight';

const successNoticeMs = 5000;

export function useSuccessNotice<T>(): [T | undefined, Dispatch<SetStateAction<T | undefined>>] {
  const [notice, setNotice] = useState<T | undefined>();

  useEffect(() => {
    if (notice === undefined) {
      return;
    }

    const timer = window.setTimeout(() => setNotice(undefined), successNoticeMs);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return [notice, setNotice];
}

export function SuccessNotice({ children }: Readonly<{ children: ReactNode }>): JSX.Element {
  return (
    <output>
      {children ? (
        <span className="border-shade mt-2 flex items-start gap-2 border border-r-white border-b-white px-2 py-1">
          <StatusLight mode="live" />
          {children}
        </span>
      ) : null}
    </output>
  );
}
