import { useEffect, useRef, useState, type JSX } from 'react';
import { NoticeMessage } from '@/components/StatusLight';
import { warn } from '@/lib/log';
import { loadSkinDraft } from '../skin-library';
import type { Skin, SkinDraft, SkinEditorResult } from '../skin-types';
import { SkinDraftEditor } from './SkinDraftEditor';
import { SkinEditorFrame } from './SkinEditorFrame';

type SkinEditorProps = Readonly<{
  skin: Skin;
  copy: boolean;
  name: string;
  activeId: string;
  customSkins: readonly Skin[];
  close: (result: SkinEditorResult) => void;
}>;

export function SkinEditor({ skin, copy, name, activeId, customSkins, close }: SkinEditorProps): JSX.Element {
  const [loaded, setLoaded] = useState<SkinDraft | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const savedId = copy ? undefined : skin.id;

  useEffect(() => {
    let active = true;
    void loadSkinDraft(skin, copy).then(
      (draft) => {
        if (active) setLoaded({ ...draft, name });
      },
      (error: unknown) => {
        warn('Could not load skin.', error);
        if (active) setLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [skin, copy, name]);

  if (loaded) {
    return (
      <SkinDraftEditor
        initial={loaded}
        initialId={savedId}
        activeId={activeId}
        customSkins={customSkins}
        close={close}
      />
    );
  }

  return (
    <SkinEditorFrame heading={heading} title={name} back={() => close({ skinId: savedId })}>
      <div role="alert">
        {loadFailed ? <NoticeMessage className="mt-3">Couldn’t load “{name}”.</NoticeMessage> : null}
      </div>
      {loadFailed ? null : <p className="mt-3">Loading…</p>}
    </SkinEditorFrame>
  );
}
