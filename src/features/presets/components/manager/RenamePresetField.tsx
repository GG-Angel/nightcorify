import { useId, useLayoutEffect, useRef, type JSX, type KeyboardEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { presetNameMaxLength } from '../../preset-names';
import type { ManagedPreset } from '@/features/presets/preset-types';
import { warn } from '@/lib/log';
import { PixelIcon } from '@/components/PixelIcon';
import { PresetTableLabel } from './PresetTableLabel';
import { controlsLabel, presetText } from './preset-table-labels';

const nameFieldBox = '-mx-1.25 -my-0.75 h-[calc(1lh+0.375rem)]';

type RenamePresetFieldProps = Readonly<{
  preset: ManagedPreset;
  editing: boolean;
  disabled?: boolean;
  edit: (editing: boolean) => void;
  rename: (name: string) => Promise<unknown>;
  reportFailure: () => void;
}>;

export function RenamePresetField({
  preset,
  editing,
  disabled,
  edit,
  rename,
  reportFailure,
}: RenamePresetFieldProps): JSX.Element {
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const label = presetText(preset);

  useLayoutEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    button.current?.focus();
  }, [editing]);

  if (editing)
    return (
      <RenameInput
        initialName={preset.name}
        rename={rename}
        reportFailure={reportFailure}
        close={(restoreFocus) => {
          refocus.current = restoreFocus;
          edit(false);
        }}
      />
    );

  return (
    <button
      ref={button}
      type="button"
      className={`${nameFieldBox} group enabled:hover:border-shade focus-visible:border-shade relative z-1 flex w-[calc(100%+10px)] items-baseline border border-dashed border-transparent px-1 py-0.5 text-left enabled:cursor-text`}
      aria-label={`Rename ${label}, ${controlsLabel[preset.mode]}`}
      title={label}
      disabled={disabled}
      onClick={() => edit(true)}
    >
      <span className="min-w-0 truncate">{preset.name}</span>
      {preset.duplicateNumber !== undefined && <PresetTableLabel>#{preset.duplicateNumber}</PresetTableLabel>}
      <PixelIcon
        name="pencil"
        className="ml-2 self-center opacity-0 group-focus-visible:opacity-70 group-enabled:group-hover:opacity-70"
      />
    </button>
  );
}

interface RenameFields {
  name: string;
}

type RenameInputProps = Readonly<{
  initialName: string;
  rename: (name: string) => Promise<unknown>;
  close: (restoreFocus: boolean) => void;
  reportFailure: () => void;
}>;

function RenameInput({ initialName, rename, close, reportFailure }: RenameInputProps) {
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setError,
    setFocus,
    formState: { defaultValues, errors, isSubmitting },
  } = useForm<RenameFields>({ defaultValues: { name: initialName } });
  const draftName = useWatch({ control, name: 'name' });
  const active = useRef<boolean>(false);
  const saving = useRef<boolean>(false);
  const notice = useRef<HTMLParagraphElement>(null);
  const countId = useId();
  const errorId = useId();
  const errorMessage = errors.name?.message ?? errors.root?.message;

  useLayoutEffect(() => {
    active.current = true;
    setFocus('name', { shouldSelect: true });
    return () => {
      active.current = false;
    };
  }, [setFocus]);

  useLayoutEffect(() => {
    if (errorMessage) notice.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [errorMessage]);

  async function save(restoreFocus: boolean) {
    if (saving.current) return;
    saving.current = true;
    try {
      await handleSubmit(async ({ name }) => {
        const next = name.trim();
        if (next === defaultValues?.name) return close(restoreFocus);
        await rename(next);
        if (active.current) close(restoreFocus);
      })();
    } catch (error) {
      warn('Could not rename preset.', error);
      if (active.current) setError('root', { type: 'storage', message: 'Could not save changes. Try again.' });
      else reportFailure();
    } finally {
      saving.current = false;
    }
  }

  function saveOnBlur() {
    if (!active.current || saving.current) return;
    if (getValues('name').trim()) void save(false);
    else close(false);
  }

  function cancelOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || saving.current) return;
    event.preventDefault();
    close(true);
  }

  return (
    <form
      className={`${nameFieldBox} group relative`}
      onSubmit={(event) => {
        event.preventDefault();
        void save(true);
      }}
    >
      <input
        {...register('name', { validate: (value) => value.trim().length > 0 || 'Enter a name.' })}
        className="border-shade aria-invalid:border-notice block h-full w-full border border-r-white border-b-white bg-white py-0.5 pr-11 pl-1"
        type="text"
        aria-label="Preset name"
        aria-invalid={Boolean(errors.name)}
        aria-describedby={errorMessage ? `${countId} ${errorId}` : countId}
        maxLength={presetNameMaxLength}
        readOnly={isSubmitting}
        onKeyDown={cancelOnEscape}
        onBlur={saveOnBlur}
      />
      <span id={countId} className="text-shade pointer-events-none absolute top-1/2 right-1.25 -translate-y-1/2">
        {draftName.length}/{presetNameMaxLength}
      </span>
      {errorMessage ? (
        <p
          ref={notice}
          id={errorId}
          role="alert"
          className="border-line bg-notice absolute top-[calc(100%+2px)] left-0 z-2 w-max max-w-full border px-1.5 py-0.5"
        >
          {errorMessage}
        </p>
      ) : null}
    </form>
  );
}
