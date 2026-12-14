import { useEffect, useId, useLayoutEffect, useRef, useState, type JSX, type ReactNode, type RefObject } from 'react';
import { Button } from '@/components/Button';
import { PixelIcon } from '@/components/PixelIcon';
import { NoticeMessage } from '@/components/StatusLight';
import { cn } from '@/lib/class-names';
import { downloadFile } from '@/lib/download-file';
import { guardLeaving } from '@/lib/leave-guard';
import { warn } from '@/lib/log';
import { useObjectUrl } from '../hooks/use-skin-image';
import { sameColors, type ColorRole } from '../skin-colors';
import { skinFileBlob } from '../skin-file';
import { loadSkinDraft, saveSkin } from '../skin-library';
import { skinNameMaxLength, uniqueSkinName } from '../skin-names';
import { showDraftColors } from '../skin-theme';
import type { Skin, SkinDraft, SkinImage } from '../skin-types';
import { DeleteSkinDialog, UnsavedChangesDialog } from './SkinEditorDialogs';
import { PopupPreview } from './PopupPreview';
import { SkinColorFields } from './SkinColorFields';
import { SkinCover } from './SkinCover';
import { SkinImageField } from './SkinImageField';

const coverHint = 'Shown at 132×132, best at 264×264. PNG, JPEG, GIF or WebP, up to 1 MB.';
const bannerHint = 'Shown at 328×78, best at 656×156. PNG, JPEG, GIF or WebP, up to 1 MB.';

export interface SkinEditorResult {
  skinId?: string | undefined;
  deleted?: string | undefined;
}

type SkinEditorProps = Readonly<{
  skin: Skin;
  copy: boolean;
  activeId: string;
  skins: readonly Skin[];
  close: (result: SkinEditorResult) => void;
}>;

type Leave = (savedId: string | undefined) => void;

interface Leaving {
  leave: Leave;
}

interface SavedDraft {
  id: string | undefined;
  draft: SkinDraft;
}

const preventUnload = (event: BeforeUnloadEvent) => event.preventDefault();

function stopGuardingLeave() {
  guardLeaving(undefined);
  window.removeEventListener('beforeunload', preventUnload);
}

const sameDraft = (a: SkinDraft, b: SkinDraft) =>
  a.name.trim() === b.name.trim() &&
  sameColors(a.colors, b.colors) &&
  a.banner?.blob === b.banner?.blob &&
  a.cover?.blob === b.cover?.blob;

const keptImage = (image: SkinImage | undefined, id: string | undefined) => image && { id, blob: image.blob };

const savedDraft = (skin: Skin, draft: SkinDraft): SkinDraft => ({
  name: skin.name,
  colors: skin.colors,
  banner: keptImage(draft.banner, skin.banner),
  cover: keptImage(draft.cover, skin.cover),
});

function statusText(saving: boolean, dirty: boolean, unsavedCopy: boolean) {
  if (saving) return 'Saving…';
  if (dirty) return 'Unsaved changes';
  if (unsavedCopy) return 'New copy, not saved yet';
  return '';
}

async function exportDraft({ name, colors, banner, cover }: SkinDraft): Promise<string | undefined> {
  const fileName = name.trim();
  try {
    const file = await skinFileBlob([{ name: fileName, colors, banner: banner?.blob, cover: cover?.blob }]);
    if (!file) return `“${fileName}” is too large to export.`;
    downloadFile(file, `${fileName}.json`);
    return;
  } catch (error) {
    warn('Could not export skin.', error);
    return `Couldn’t export “${fileName}”. Try again.`;
  }
}

export function SkinEditor({ skin, copy, activeId, skins, close }: SkinEditorProps): JSX.Element {
  const [draftName] = useState(() =>
    copy ? uniqueSkinName(skin.name, new Set(skins.map(({ name }) => name))) : skin.name,
  );
  const [loaded, setLoaded] = useState<SkinDraft | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const savedId = copy ? undefined : skin.id;

  useEffect(() => {
    let active = true;
    void loadSkinDraft(skin, copy).then(
      (draft) => {
        if (active) setLoaded({ ...draft, name: draftName });
      },
      (error: unknown) => {
        warn('Could not load skin.', error);
        if (active) setLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [skin, copy, draftName]);

  if (loaded) {
    return <DraftEditor initial={loaded} initialId={savedId} activeId={activeId} skins={skins} close={close} />;
  }

  return (
    <EditorFrame
      heading={heading}
      title={draftName}
      active={savedId === activeId}
      back={() => close({ skinId: savedId })}
    >
      <div role="alert">
        {loadFailed ? <NoticeMessage className="mt-3">Couldn’t load “{draftName}”.</NoticeMessage> : null}
      </div>
      {loadFailed ? null : <p className="mt-3">Loading…</p>}
    </EditorFrame>
  );
}

type EditorFrameProps = Readonly<{
  heading: RefObject<HTMLHeadingElement | null>;
  title: string;
  active: boolean;
  back: () => void;
  backDisabled?: boolean;
  children: ReactNode;
}>;

function EditorFrame({ heading, title, active, back, backDisabled, children }: EditorFrameProps) {
  const headingId = useId();

  useLayoutEffect(() => heading.current?.focus(), [heading]);

  return (
    <section aria-labelledby={headingId} className="@container flex grow flex-col">
      <button type="button" className="self-start underline underline-offset-2" disabled={backDisabled} onClick={back}>
        ← Skins
      </button>
      <div className="mt-3 flex items-center gap-2">
        <h2 ref={heading} id={headingId} tabIndex={-1} className="tracking-heading min-w-0 truncate">
          Edit “{title}”
        </h2>
        {active ? (
          <span className="border-line bg-on text-on-ink flex flex-none items-center gap-1 border px-1">
            <PixelIcon name="check" />
            Active
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

type DraftEditorProps = Readonly<{
  initial: SkinDraft;
  initialId: string | undefined;
  activeId: string;
  skins: readonly Skin[];
  close: (result: SkinEditorResult) => void;
}>;

function DraftEditor({ initial, initialId, activeId, skins, close }: DraftEditorProps) {
  const [saved, setSaved] = useState<SavedDraft>({ id: initialId, draft: initial });
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>();
  const [exportError, setExportError] = useState<string | undefined>();
  const [leaving, setLeaving] = useState<Leaving | undefined>();
  const [deleting, setDeleting] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const name = draft.name.trim();
  const named = name !== '';
  const dirty = !sameDraft(draft, saved.draft);
  const unsavedCopy = saved.id === undefined;
  const canSave = named && (dirty || unsavedCopy);
  const title = unsavedCopy ? draft.name : saved.draft.name;
  const takenNames = new Set(skins.filter(({ id }) => id !== saved.id).map((skin) => skin.name));
  const { colors } = draft;

  useEffect(() => {
    showDraftColors(colors);
    return () => showDraftColors(undefined);
  }, [colors]);

  useEffect(() => {
    if (!dirty) return;
    guardLeaving((leave) => setLeaving({ leave }));
    window.addEventListener('beforeunload', preventUnload);
    return stopGuardingLeave;
  }, [dirty]);

  async function save(): Promise<Skin | undefined> {
    setSaving(true);
    setSaveError(undefined);
    try {
      const skin = await saveSkin(draft, saved.id);
      const next = savedDraft(skin, draft);
      setSaved({ id: skin.id, draft: next });
      setDraft(next);
      return skin;
    } catch (error) {
      warn('Could not save skin.', error);
      setSaveError(`Couldn’t save “${name}”. Try again.`);
      return;
    } finally {
      setSaving(false);
    }
  }

  function leaveNow(leave: Leave, savedId: string | undefined) {
    setLeaving(undefined);
    stopGuardingLeave();
    leave(savedId);
  }

  async function saveAndLeave(leave: Leave) {
    const skin = await save();
    if (skin) leaveNow(leave, skin.id);
    else setLeaving(undefined);
  }

  function back() {
    const toGrid: Leave = (savedId) => close({ skinId: savedId });
    if (dirty) setLeaving({ leave: toGrid });
    else toGrid(saved.id);
  }

  function changeColor(role: ColorRole, color: string) {
    setDraft((current) => ({ ...current, colors: { ...current.colors, [role]: color } }));
  }

  function changeImage(slot: 'banner' | 'cover', image: SkinImage | undefined) {
    setDraft((current) => ({ ...current, [slot]: image }));
  }

  return (
    <EditorFrame heading={heading} title={title} active={saved.id === activeId} back={back} backDisabled={saving}>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          size="large"
          primary
          icon="save"
          disabled={saving || !canSave}
          onClick={() =>
            void save().then((skin) => {
              if (skin) heading.current?.focus();
            })
          }
        >
          Save
        </Button>
        <Button size="large" icon="reset" disabled={saving || !dirty} onClick={() => setDraft(saved.draft)}>
          Discard
        </Button>
        <output className="min-w-0 flex-1 truncate">{statusText(saving, dirty, unsavedCopy)}</output>
        <div className="flex items-center gap-2">
          <Button
            size="large"
            icon="export"
            disabled={saving || !named}
            onClick={() => {
              setExportError(undefined);
              void exportDraft(draft).then(setExportError);
            }}
          >
            Export
          </Button>
          {unsavedCopy ? null : (
            <Button size="large" icon="delete" disabled={saving} onClick={() => setDeleting(true)}>
              Delete…
            </Button>
          )}
        </div>
      </div>
      <div role="alert">
        {saveError ? <NoticeMessage className="mt-2">{saveError}</NoticeMessage> : null}
        {exportError ? <NoticeMessage className="mt-2">{exportError}</NoticeMessage> : null}
      </div>
      <div className="mt-4 grid gap-4 @min-[34rem]:grid-cols-[minmax(0,1fr)_356px] @min-[34rem]:grid-rows-[auto_1fr] @min-[34rem]:gap-x-3">
        <SkinNameField
          name={draft.name}
          taken={takenNames}
          readOnly={saving}
          change={(next) => setDraft((current) => ({ ...current, name: next }))}
        />
        <SkinImages
          draft={draft}
          disabled={saving}
          change={changeImage}
          className="@min-[34rem]:col-start-2 @min-[34rem]:row-span-2 @min-[34rem]:row-start-1"
        />
        <SkinColorFields colors={colors} change={changeColor} disabled={saving} />
      </div>
      <UnsavedChangesDialog
        open={leaving !== undefined}
        name={title}
        canSave={named}
        saving={saving}
        keepEditing={() => setLeaving(undefined)}
        discard={() => {
          if (leaving) leaveNow(leaving.leave, saved.id);
        }}
        save={() => {
          if (leaving) void saveAndLeave(leaving.leave);
        }}
      />
      {saved.id === undefined ? null : (
        <DeleteSkinDialog
          open={deleting}
          id={saved.id}
          name={saved.draft.name}
          active={saved.id === activeId}
          close={() => setDeleting(false)}
          deleted={() => close({ deleted: saved.draft.name })}
        />
      )}
    </EditorFrame>
  );
}

type SkinNameFieldProps = Readonly<{
  name: string;
  taken: ReadonlySet<string>;
  readOnly: boolean;
  change: (name: string) => void;
}>;

function SkinNameField({ name, taken, readOnly, change }: SkinNameFieldProps) {
  const inputId = useId();
  const countId = useId();
  const messageId = useId();
  const trimmed = name.trim();
  const missing = trimmed === '';

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId}>Name</label>
      <div className="relative">
        <input
          id={inputId}
          className="border-shade aria-invalid:border-notice block h-6 w-full border border-r-white border-b-white bg-white py-0.5 pr-11 pl-1"
          type="text"
          value={name}
          maxLength={skinNameMaxLength}
          readOnly={readOnly}
          aria-invalid={missing}
          aria-describedby={`${countId} ${messageId}`}
          onChange={({ currentTarget }) => change(currentTarget.value)}
        />
        <span id={countId} className="text-shade pointer-events-none absolute top-1/2 right-1.25 -translate-y-1/2">
          {name.length}/{skinNameMaxLength}
        </span>
      </div>
      {missing ? <NoticeMessage id={messageId}>Enter a name to save.</NoticeMessage> : null}
      {taken.has(trimmed) ? (
        <p id={messageId} className="text-shade">
          Will be saved as “{uniqueSkinName(trimmed, taken)}”.
        </p>
      ) : null}
    </div>
  );
}

type SkinImagesProps = Readonly<{
  draft: SkinDraft;
  disabled: boolean;
  change: (slot: 'banner' | 'cover', image: SkinImage | undefined) => void;
  className: string;
}>;

function SkinImages({ draft, disabled, change, className }: SkinImagesProps) {
  const coverUrl = useObjectUrl(draft.cover?.blob);
  const bannerUrl = useObjectUrl(draft.banner?.blob);
  const previewHeadingId = useId();

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex items-start gap-3">
        <div className="border-line bg-button shadow-key box-content w-33 flex-none rounded-xs border p-1">
          <SkinCover colors={draft.colors} url={coverUrl} />
          <p className="mt-1 line-clamp-2 h-[2lh] wrap-anywhere">{draft.name}</p>
        </div>
        <div className="min-w-0 grow">
          <SkinImageField
            label="Cover"
            hint={coverHint}
            image={draft.cover}
            disabled={disabled}
            change={(image) => change('cover', image)}
          />
        </div>
      </div>
      <section
        aria-labelledby={previewHeadingId}
        className="flex flex-col gap-2 @min-[34rem]:sticky @min-[34rem]:top-4"
      >
        <h3 id={previewHeadingId} className="border-shade border-b pb-0.5">
          Popup preview
        </h3>
        <PopupPreview bannerUrl={bannerUrl} />
        <SkinImageField
          label="Banner"
          hint={bannerHint}
          image={draft.banner}
          disabled={disabled}
          change={(image) => change('banner', image)}
        />
      </section>
    </div>
  );
}
