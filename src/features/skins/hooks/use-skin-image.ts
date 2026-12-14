import { useEffect, useState } from 'react';
import { warn } from '@/lib/log';
import { loadSkinImage } from '../skin-images';

export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [object, setObject] = useState<{ blob: Blob; url: string } | undefined>();

  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setObject({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return blob && object?.blob === blob ? object.url : undefined;
}

export function useSkinImageUrl(id: string | undefined): string | undefined {
  const [loaded, setLoaded] = useState<{ id: string; blob: Blob } | undefined>();

  useEffect(() => {
    if (id === undefined) return;
    let active = true;
    void loadSkinImage(id).then(
      (blob) => {
        if (active && blob) setLoaded({ id, blob });
      },
      (error: unknown) => warn('Could not load skin image.', error),
    );
    return () => {
      active = false;
    };
  }, [id]);

  return useObjectUrl(id !== undefined && loaded?.id === id ? loaded.blob : undefined);
}
