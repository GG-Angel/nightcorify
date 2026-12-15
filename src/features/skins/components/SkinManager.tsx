import { useId, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { Button } from '@/components/Button';
import { NoticeMessage } from '@/components/StatusLight';
import { SuccessNotice, useSuccessNotice } from '@/components/SuccessNotice';
import { cn } from '@/lib/class-names';
import { builtInSkins } from '../built-in-skins';
import { useSkins } from '../hooks/use-skins';
import { importSkins } from '../skin-library';
import { takenSkinNames, uniqueSkinName } from '../skin-names';
import { customSkinLimit } from '../skin-storage';
import type { Skin, SkinEditorResult } from '../skin-types';
import { ImportSkinsDialog } from './ImportSkinsDialog';
import { NewSkinCard } from './NewSkinCard';
import { skinGroupHeadingClass } from './skin-group-heading';
import { SkinCard, skinCardId } from './SkinCard';
import { SkinEditor } from './SkinEditor';

interface Editing {
  skin: Skin;
  copy: boolean;
  name: string;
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
  const headingId = useId();
  const newSkinButton = useRef<HTMLButtonElement>(null);
  const finishedEditing = useRef<SkinEditorResult | undefined>(undefined);
  const [editing, setEditing] = useState<Editing | undefined>();
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useSuccessNotice<SkinNotice>();

  const usable = skins.ready && !skins.failed;
  const full = skins.custom.length >= customSkinLimit;
  const canAdd = usable && !full;

  useLayoutEffect(() => {
    const finished = finishedEditing.current;
    if (editing || !finished) return;
    finishedEditing.current = undefined;
    const card = finished.skinId === undefined ? null : document.getElementById(skinCardId(finished.skinId));
    (card ?? newSkinButton.current)?.focus();
  }, [editing]);

  function startEditing(skin: Skin, copy: boolean) {
    const name = copy ? uniqueSkinName(skin.name, takenSkinNames(skins.custom)) : skin.name;
    setEditing({ skin, copy, name });
  }

  function finishEditing(result: SkinEditorResult) {
    finishedEditing.current = result;
    setEditing(undefined);
    if (result.deleted !== undefined) setNotice({ text: `Deleted “${result.deleted}”.` });
  }

  if (editing) {
    return (
      <SkinEditor
        skin={editing.skin}
        copy={editing.copy}
        name={editing.name}
        activeId={skins.active.id}
        customSkins={skins.custom}
        close={finishEditing}
      />
    );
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

type SkinGroupProps = Readonly<{
  heading: string;
  count?: string;
  children: ReactNode;
}>;

function SkinGroup({ heading, count, children }: SkinGroupProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="mt-4">
      <h3 id={headingId} className={cn(skinGroupHeadingClass, 'flex justify-between')}>
        {heading}
        {count === undefined ? null : <span className="text-shade">{count}</span>}
      </h3>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{children}</ul>
    </section>
  );
}
