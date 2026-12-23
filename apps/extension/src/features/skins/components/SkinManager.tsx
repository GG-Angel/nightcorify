import { builtInSkins } from '@nightcorify/formats/skins/built-in-skins';
import { takenSkinNames } from '@nightcorify/formats/skins/skin-names';
import type { Skin, SkinEditorResult } from '@nightcorify/formats/skins/skin-types';
import { Button } from '@nightcorify/ui/components/Button';
import { NoticeMessage } from '@nightcorify/ui/components/NoticeMessage';
import { SuccessNotice, useSuccessNotice } from '@nightcorify/ui/components/SuccessNotice';
import { type JSX, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import * as v from 'valibot';
import { useSkins } from '../hooks/use-skins';
import { importSkins } from '../skin-library';
import { customSkinLimit } from '../skin-storage';
import { ImportSkinsDialog } from './ImportSkinsDialog';
import { NewSkinCard } from './NewSkinCard';
import { SkinCard, skinCardId } from './SkinCard';
import { SkinGroup } from './SkinGroup';

const SkinEditorResultSchema = v.object({
  skinId: v.optional(v.string()),
  deleted: v.optional(v.string()),
  failed: v.optional(v.string()),
});

function editorResult(state: unknown): SkinEditorResult | null {
  const result = v.safeParse(SkinEditorResultSchema, state);
  return result.success ? result.output : null;
}

interface SkinNotice {
  text: string;
  highlighted?: ReadonlySet<string> | undefined;
}

const importedNotice = (skins: readonly Skin[]): SkinNotice => ({
  text: `Imported ${skins.length} ${skins.length === 1 ? 'skin' : 'skins'}.`,
  highlighted: new Set(skins.map(({ id }) => id)),
});

export function SkinManager(): JSX.Element {
  const skins = useSkins();
  const location = useLocation();
  const navigate = useNavigate();
  const headingId = useId();
  const newSkinButton = useRef<HTMLButtonElement>(null);
  const [finished] = useState(() => editorResult(location.state));
  const focusPending = useRef(finished !== null);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useSuccessNotice<SkinNotice>();

  const usable = skins.ready && !skins.failed;
  const full = skins.custom.length >= customSkinLimit;
  const canAdd = usable && !full;

  useEffect(() => {
    if (!finished) {
      return;
    }

    if (finished.deleted !== undefined) {
      setNotice({ text: `Deleted “${finished.deleted}”.` });
    }

    void navigate('.', { replace: true, state: null });
  }, [finished, navigate, setNotice]);

  useLayoutEffect(() => {
    if (!skins.ready || !focusPending.current) {
      return;
    }

    focusPending.current = false;
    const card = finished?.skinId === undefined ? null : document.getElementById(skinCardId(finished.skinId));
    (card ?? newSkinButton.current)?.focus();
  }, [skins.ready, finished]);

  function startEditing(skin: Skin, copy: boolean) {
    void navigate(`${copy ? 'copy' : 'edit'}/${skin.id}`);
  }

  const cards = (group: readonly Skin[], builtIn: boolean) =>
    group.map((skin) => (
      <SkinCard
        key={skin.id}
        skin={skin}
        builtIn={builtIn}
        active={skin.id === skins.active.id}
        highlighted={notice?.highlighted?.has(skin.id) ?? false}
        disabled={!skins.ready}
        copyDisabled={!canAdd}
        choose={() => skins.choose(skin.id)}
        edit={() => startEditing(skin, builtIn)}
      />
    ));

  return (
    <section aria-labelledby={headingId} className="flex grow flex-col">
      <h2 id={headingId} className="tracking-heading uppercase">
        Skins
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="large" icon="import" disabled={!canAdd} onClick={() => setImporting(true)}>
          Import…
        </Button>
      </div>
      <div role="alert">
        {skins.failed ? <NoticeMessage className="mt-2">Couldn’t load custom skins.</NoticeMessage> : null}
        {finished?.failed === undefined ? null : (
          <NoticeMessage className="mt-2">Couldn’t load “{finished.failed}”.</NoticeMessage>
        )}
        {usable && full ? (
          <NoticeMessage className="mt-2">
            You’ve reached the limit of {customSkinLimit} custom skins. Delete one to add another.
          </NoticeMessage>
        ) : null}
      </div>
      <SuccessNotice>{notice?.text}</SuccessNotice>
      <SkinGroup heading="Built-in">{cards(builtInSkins, true)}</SkinGroup>
      <SkinGroup heading="Custom skins" count={`${skins.custom.length} of ${customSkinLimit}`}>
        {cards(skins.custom, false)}
        <NewSkinCard
          ref={newSkinButton}
          title={`Copies ${skins.active.name}`}
          disabled={!canAdd}
          onClick={() => startEditing(skins.active, true)}
        />
      </SkinGroup>
      <ImportSkinsDialog
        open={importing}
        existingNames={takenSkinNames(skins.custom)}
        room={customSkinLimit - skins.custom.length}
        add={importSkins}
        close={() => setImporting(false)}
        imported={(added) => {
          setImporting(false);
          setNotice(importedNotice(added));
        }}
      />
    </section>
  );
}
