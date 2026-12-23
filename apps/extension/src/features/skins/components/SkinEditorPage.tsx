import { builtInSkins } from '@nightcorify/formats/skins/built-in-skins';
import { takenSkinNames, uniqueSkinName } from '@nightcorify/formats/skins/skin-names';
import type { Skin, SkinDraft, SkinEditorResult } from '@nightcorify/formats/skins/skin-types';
import { warn } from '@nightcorify/ui/lib/log';
import { type JSX, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useSkins } from '../hooks/use-skins';
import { loadSkinDraft } from '../skin-library';
import { SkinDraftEditor } from './SkinDraftEditor';

interface Editing {
  route: string;
  draft: SkinDraft;
  savedId: string | undefined;
}

const skinsPath = '/skins';

export function SkinEditorPage(): JSX.Element | null {
  const { mode, skinId = '' } = useParams();
  const navigate = useNavigate();
  const skins = useSkins();
  const [editing, setEditing] = useState<Editing | undefined>();
  const savedCopyRoute = useRef<string | undefined>(undefined);

  const copy = mode === 'copy';
  const validMode = copy || mode === 'edit';
  const route = `${mode}/${skinId}`;
  const editable = copy ? [...builtInSkins, ...skins.custom] : skins.custom;
  const skin = editable.find(({ id }) => id === skinId);
  const loaded = editing?.route === route || route === savedCopyRoute.current;
  const missing = !validMode || (skins.ready && !skin && !loaded);

  useEffect(() => {
    if (!skin || loaded) {
      return;
    }

    let current = true;
    const name = copy ? uniqueSkinName(skin.name, takenSkinNames(skins.custom)) : skin.name;
    loadSkinDraft(skin, copy).then(
      (draft) => {
        if (current) {
          setEditing({ route, draft: { ...draft, name }, savedId: copy ? undefined : skin.id });
        }
      },
      (error: unknown) => {
        warn('Could not load skin.', error);
        const result: SkinEditorResult = { failed: name };
        if (current) {
          void navigate(skinsPath, { replace: true, state: result });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [skin, loaded, copy, route, skins.custom, navigate]);

  if (missing) {
    return <Navigate to={skinsPath} replace />;
  }

  if (!loaded || !editing) {
    return null;
  }

  function rememberSaved(saved: Skin) {
    if (!copy) {
      return;
    }

    const savedRoute = `edit/${saved.id}`;
    savedCopyRoute.current = savedRoute;
    void navigate(`${skinsPath}/${savedRoute}`, { replace: true });
  }

  return (
    <SkinDraftEditor
      key={editing.route}
      initial={editing.draft}
      initialId={editing.savedId}
      activeId={skins.active.id}
      customSkins={skins.custom}
      saved={rememberSaved}
      close={(result) => void navigate(skinsPath, { state: result })}
    />
  );
}
