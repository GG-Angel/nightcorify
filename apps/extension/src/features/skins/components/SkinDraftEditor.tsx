import { type ColorRole, sameColors } from '@nightcorify/formats/skins/skin-colors';
import { skinFileBlob } from '@nightcorify/formats/skins/skin-file';
import { takenSkinNames } from '@nightcorify/formats/skins/skin-names';
import type {
  Skin,
  SkinDraft,
  SkinEditorResult,
  SkinImage,
  SkinImageSlot,
} from '@nightcorify/formats/skins/skin-types';
import { Button } from '@nightcorify/ui/components/Button';
import { MenuItem } from '@nightcorify/ui/components/MenuItem';
import { NoticeMessage } from '@nightcorify/ui/components/NoticeMessage';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { Tabs } from '@nightcorify/ui/components/Tabs';
import { cn } from '@nightcorify/ui/lib/class-names';
import { warn } from '@nightcorify/ui/lib/log';
import { type JSX, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { downloadFile } from '@/lib/download-file';
import { guardLeaving } from '@/lib/leave-guard';
import { saveSkin } from '../skin-library';
import { showDraftColors } from '../skin-theme';
import { DeleteSkinDialog } from './DeleteSkinDialog';
import { SkinColorFields } from './SkinColorFields';
import { SkinEditorFrame } from './SkinEditorFrame';
import { SkinImageField } from './SkinImageField';
import { SkinMarks } from './SkinMarks';
import { SkinNameField } from './SkinNameField';
import { SkinPreviews } from './SkinPreviews';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

const savedFeedbackMs = 1000;
const editorColumns = 'grid @min-[34rem]:grid-cols-[minmax(0,1fr)_22.25rem] @min-[34rem]:gap-x-4';

type Leave = (savedId: string | undefined) => void;

interface Leaving {
  leave: Leave;
}

interface SavedDraft {
  id: string | undefined;
  draft: SkinDraft;
}

const sameDraft = (a: SkinDraft, b: SkinDraft) =>
  a.name.trim() === b.name.trim() &&
  sameColors(a.colors, b.colors) &&
  a.banner?.blob === b.banner?.blob &&
  a.banner?.position === b.banner?.position &&
  a.cover?.blob === b.cover?.blob &&
  a.cover?.position === b.cover?.position;

const keptImage = (image: SkinImage | undefined, id: string | undefined) => image && { ...image, id };

const savedDraft = (skin: Skin, draft: SkinDraft): SkinDraft => ({
  name: skin.name,
  colors: skin.colors,
  banner: keptImage(draft.banner, skin.banner),
  cover: keptImage(draft.cover, skin.cover),
});

function statusText(saving: boolean, dirty: boolean, unsavedCopy: boolean, justSaved: boolean) {
  if (saving) {
    return 'Saving…';
  }

  if (dirty) {
    return 'Unsaved changes';
  }

  if (unsavedCopy) {
    return 'Unsaved copy';
  }

  if (justSaved) {
    return 'Saved';
  }

  return '';
}

function placeBelowTrigger(menu: HTMLElement, trigger: HTMLElement) {
  const { bottom, right } = trigger.getBoundingClientRect();
  menu.style.top = `${bottom}px`;
  menu.style.right = `${document.documentElement.clientWidth - right}px`;
}

async function exportDraft({ name, colors, banner, cover }: SkinDraft): Promise<string | undefined> {
  const fileName = name.trim();
  try {
    const file = await skinFileBlob([
      {
        name: fileName,
        colors,
        banner: banner?.blob,
        bannerPosition: banner?.position,
        cover: cover?.blob,
        coverPosition: cover?.position,
      },
    ]);
    if (!file) {
      return `“${fileName}” is too large to export.`;
    }

    downloadFile(file, `${fileName}.json`);
    return;
  } catch (error) {
    warn('Could not export skin.', error);
    return `Couldn’t export “${fileName}”. Try again.`;
  }
}

type SkinDraftEditorProps = Readonly<{
  initial: SkinDraft;
  initialId: string | undefined;
  activeId: string;
  customSkins: readonly Skin[];
  saved: (skin: Skin) => void;
  close: (result: SkinEditorResult) => void;
}>;

export function SkinDraftEditor({
  initial,
  initialId,
  activeId,
  customSkins,
  saved: onSaved,
  close,
}: SkinDraftEditorProps): JSX.Element {
  const [saved, setSaved] = useState<SavedDraft>({ id: initialId, draft: initial });
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>();
  const [exportError, setExportError] = useState<string | undefined>();
  const [leaving, setLeaving] = useState<Leaving | undefined>();
  const [deleting, setDeleting] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const moreMenu = useRef<HTMLDivElement>(null);
  const moreMenuId = useId();
  const blockingLeave = useRef(false);
  const blocker = useBlocker(() => blockingLeave.current);

  const name = draft.name.trim();
  const named = name !== '';
  const dirty = !sameDraft(draft, saved.draft);
  const unsavedCopy = saved.id === undefined;
  const canSave = named && (dirty || unsavedCopy);
  const title = unsavedCopy ? draft.name : saved.draft.name;
  const takenNames = takenSkinNames(customSkins, saved.id);
  const status = statusText(saving, dirty, unsavedCopy, justSaved);
  const active = saved.id === activeId;
  const { colors } = draft;
  const pendingLeave = leaving?.leave ?? (blocker.state === 'blocked' ? blocker.proceed : undefined);

  useLayoutEffect(() => {
    blockingLeave.current = dirty;
  }, [dirty]);

  useEffect(() => {
    showDraftColors(colors);
    return () => showDraftColors(undefined);
  }, [colors]);

  useEffect(() => {
    if (!dirty) {
      return;
    }

    return guardLeaving((leave) => setLeaving({ leave }));
  }, [dirty]);

  useEffect(() => {
    if (!justSaved) {
      return;
    }

    const timer = setTimeout(() => setJustSaved(false), savedFeedbackMs);
    return () => clearTimeout(timer);
  }, [justSaved]);

  async function save(): Promise<Skin | undefined> {
    setSaving(true);
    setSaveError(undefined);
    try {
      const skin = await saveSkin(draft, saved.id);
      const next = savedDraft(skin, draft);
      setSaved({ id: skin.id, draft: next });
      setDraft(next);
      blockingLeave.current = false;
      onSaved(skin);
      return skin;
    } catch (error) {
      warn('Could not save skin.', error);
      setSaveError(`Couldn’t save “${name}”. Try again.`);
      return;
    } finally {
      setSaving(false);
    }
  }

  function stay() {
    setLeaving(undefined);
    if (blocker.state === 'blocked') {
      blocker.reset();
    }
  }

  function leaveNow(leave: Leave, savedId: string | undefined) {
    setLeaving(undefined);
    blockingLeave.current = false;
    leave(savedId);
  }

  async function saveAndLeave(leave: Leave) {
    const skin = await save();
    if (skin) {
      leaveNow(leave, skin.id);
    } else {
      stay();
    }
  }

  function back() {
    const toGrid: Leave = (savedId) => close({ skinId: savedId });
    if (dirty) {
      setLeaving({ leave: toGrid });
    } else {
      toGrid(saved.id);
    }
  }

  function changeColor(role: ColorRole, color: string) {
    setDraft((current) => ({ ...current, colors: { ...current.colors, [role]: color } }));
  }

  function changeImage(slot: SkinImageSlot, image: SkinImage | undefined) {
    setDraft((current) => ({ ...current, [slot]: image }));
  }

  function chooseMoreAction(action: () => void) {
    moreMenu.current?.hidePopover();
    action();
  }

  return (
    <SkinEditorFrame heading={heading} title={title} back={back} backDisabled={saving}>
      <div className={cn(editorColumns, 'mt-3 items-start gap-2')}>
        <div className="flex items-start gap-2">
          <SkinNameField
            name={draft.name}
            taken={takenNames}
            readOnly={saving}
            change={(next) => setDraft((current) => ({ ...current, name: next }))}
          />
          <SkinMarks active={active} />
          <output className="sr-only">{status}</output>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button icon="reset" disabled={saving || !dirty} onClick={() => setDraft(saved.draft)}>
            Discard
          </Button>
          <Button
            primary
            icon={justSaved ? 'check' : 'save'}
            disabled={saving || !canSave}
            onClick={() =>
              void save().then((skin) => {
                if (!skin) {
                  return;
                }

                setJustSaved(true);
                heading.current?.focus();
              })
            }
          >
            Save
          </Button>
          <Button
            ref={moreButton}
            size="icon"
            popoverTarget={moreMenuId}
            disabled={saving}
            aria-label="More actions"
            title="More actions"
          >
            <PixelIcon name="menu" />
          </Button>
          <div
            ref={moreMenu}
            id={moreMenuId}
            popover="auto"
            className="border-line bg-button text-ink fixed inset-auto m-0 min-w-32 border"
            onBeforeToggle={(event) => {
              if (event.newState === 'open' && moreButton.current) {
                placeBelowTrigger(event.currentTarget, moreButton.current);
              }
            }}
          >
            <MenuItem
              icon="export"
              disabled={!named}
              onClick={() =>
                chooseMoreAction(() => {
                  setExportError(undefined);
                  void exportDraft(draft).then(setExportError);
                })
              }
            >
              Export
            </MenuItem>
            {unsavedCopy ? null : (
              <MenuItem icon="delete" onClick={() => chooseMoreAction(() => setDeleting(true))}>
                Delete…
              </MenuItem>
            )}
          </div>
        </div>
      </div>
      <div role="alert">
        {saveError ? <NoticeMessage className="mt-2">{saveError}</NoticeMessage> : null}
        {exportError ? <NoticeMessage className="mt-2">{exportError}</NoticeMessage> : null}
      </div>
      <div className={cn(editorColumns, 'mt-4 gap-4')}>
        <Tabs
          label="Skin parts"
          className="flex min-w-0 flex-col @min-[34rem]:h-0 @min-[34rem]:min-h-full"
          panelClassName="pt-3 @min-[34rem]:min-h-0 @min-[34rem]:flex-1 @min-[34rem]:overflow-y-auto @min-[34rem]:pr-1"
          tabs={[
            {
              label: 'Colors',
              content: <SkinColorFields colors={colors} change={changeColor} disabled={saving} />,
            },
            {
              label: 'Images',
              content: (
                <div className="flex flex-col gap-5">
                  <SkinImageField
                    label="Banner"
                    frameClassName="aspect-[328/78] w-full"
                    image={draft.banner}
                    disabled={saving}
                    change={(image) => changeImage('banner', image)}
                  />
                  <SkinImageField
                    label="Cover"
                    frameClassName="size-24"
                    image={draft.cover}
                    disabled={saving}
                    change={(image) => changeImage('cover', image)}
                  />
                </div>
              ),
            },
          ]}
        />
        <SkinPreviews draft={draft} />
      </div>
      <UnsavedChangesDialog
        open={pendingLeave !== undefined}
        name={title}
        canSave={named}
        saving={saving}
        keepEditing={stay}
        discard={() => {
          if (pendingLeave) {
            leaveNow(pendingLeave, saved.id);
          }
        }}
        save={() => {
          if (pendingLeave) {
            void saveAndLeave(pendingLeave);
          }
        }}
      />
      {saved.id === undefined ? null : (
        <DeleteSkinDialog
          open={deleting}
          id={saved.id}
          name={saved.draft.name}
          active={active}
          close={() => {
            setDeleting(false);
            moreButton.current?.focus();
          }}
          deleted={() => {
            blockingLeave.current = false;
            close({ deleted: saved.draft.name });
          }}
        />
      )}
    </SkinEditorFrame>
  );
}
