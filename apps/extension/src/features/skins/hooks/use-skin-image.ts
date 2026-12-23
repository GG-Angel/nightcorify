import { warn } from '@nightcorify/ui/lib/log';
import { useEffect, useMemo, useState } from 'react';
import { loadSkinImage } from '../skin-images';

export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const url = useMemo(() => blob && URL.createObjectURL(blob), [blob]);

  useEffect(() => {
    if (!url) {
      return;
    }

    return () => URL.revokeObjectURL(url);
  }, [url]);

  return url;
}

export function useSkinImageUrl(id: string | undefined): string | undefined {
  const [loaded, setLoaded] = useState<{ id: string; blob: Blob } | undefined>();

  useEffect(() => {
    if (id === undefined) {
      return;
    }

    let active = true;
    void loadSkinImage(id).then(
      (blob) => {
        if (active && blob) {
          setLoaded({ id, blob });
        }
      },
      (error: unknown) => warn('Could not load skin image.', error),
    );
    return () => {
      active = false;
    };
  }, [id]);

  return useObjectUrl(id !== undefined && loaded?.id === id ? loaded.blob : undefined);
}
