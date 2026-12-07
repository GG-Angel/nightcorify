import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { useForm } from 'react-hook-form';
import { warn } from '@/lib/log';
import { presetNameMaxLength } from '../../../features/presets/storage';
import { Button } from '../../ui/Button';
import { glyph } from '../../ui/glyphs';

const saveErrorId = 'save-error';

type SaveAsFields = { name: string };

type SaveAsFormProps = Readonly<{
  initialName: string;
  save: (name: string) => Promise<boolean>;
  close: () => void;
  showingExport: boolean;
}>;

export function SaveAsForm({ initialName, save, close, showingExport }: SaveAsFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<SaveAsFields>({ defaultValues: { name: initialName } });
  const active = useRef(false);
  const viewVersion = useRef(0);
  const errorMessage = errors.name?.message ?? errors.root?.message;

  useLayoutEffect(() => {
    active.current = true;
    setFocus('name', { shouldSelect: true });
    return () => {
      active.current = false;
    };
  }, [setFocus]);

  useLayoutEffect(() => {
    if (showingExport) viewVersion.current++;
  }, [showingExport]);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') close();
  }

  async function submit({ name }: SaveAsFields) {
    const submittedFrom = viewVersion.current;

    try {
      const saved = await save(name.trim());
      if (saved && active.current && submittedFrom === viewVersion.current) close();
    } catch (error) {
      warn('Could not store presets.', error);
      if (active.current) setError('root', { type: 'storage', message: 'Could not save presets. Try again.' });
    }
  }

  return (
    <>
      <form id="save-form" className="mt-0.75 flex gap-0.75" onSubmit={(event) => void handleSubmit(submit)(event)}>
        <input
          {...register('name', { validate: (name) => name.trim().length > 0 || 'Enter a preset name.' })}
          id="save-name"
          className="h-6.5 min-w-0 flex-1 border border-shade border-r-white border-b-white bg-white px-1"
          type="text"
          aria-label="Preset name"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errorMessage ? saveErrorId : undefined}
          placeholder="Preset name"
          maxLength={presetNameMaxLength}
          readOnly={isSubmitting}
          onKeyDown={closeOnEscape}
          required
        />
        <Button className="h-6.5 px-2.5" type="submit" disabled={isSubmitting} onKeyDown={closeOnEscape}>
          OK
        </Button>
        <Button id="save-cancel" className="h-6.5 px-2.5" aria-label="Cancel" onClick={close} onKeyDown={closeOnEscape}>
          {glyph.close}
        </Button>
      </form>
      {errorMessage ? (
        <p id={saveErrorId} className="mt-0.75 px-1" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </>
  );
}
