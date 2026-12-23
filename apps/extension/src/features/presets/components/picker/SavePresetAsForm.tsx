import { presetNameMaxLength } from '@nightcorify/formats/presets/preset-names';
import { Button } from '@nightcorify/ui/components/Button';
import { NoticeMessage } from '@nightcorify/ui/components/NoticeMessage';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { warn } from '@nightcorify/ui/lib/log';
import { type JSX, type KeyboardEvent, useLayoutEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';

const saveErrorId = 'save-error';

interface SaveAsFields {
  name: string;
}

type SavePresetAsFormProps = Readonly<{
  initialName: string;
  save: (name: string) => Promise<boolean>;
  close: () => void;
}>;

export function SavePresetAsForm({ initialName, save, close }: SavePresetAsFormProps): JSX.Element {
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<SaveAsFields>({ defaultValues: { name: initialName } });
  const active = useRef(false);
  const errorMessage = errors.name?.message ?? errors.root?.message;

  useLayoutEffect(() => {
    active.current = true;
    setFocus('name', { shouldSelect: true });
    return () => {
      active.current = false;
    };
  }, [setFocus]);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      close();
    }
  }

  async function submit({ name }: SaveAsFields) {
    try {
      const saved = await save(name.trim());
      if (saved && active.current) {
        close();
      }
    } catch (error) {
      warn('Could not store presets.', error);
      if (active.current) {
        setError('root', { type: 'storage', message: 'Couldn’t save preset. Try again.' });
      }
    }
  }

  return (
    <>
      <form id="save-form" className="mt-1 flex gap-1" onSubmit={(event) => void handleSubmit(submit)(event)}>
        <input
          {...register('name', { validate: (name) => name.trim().length > 0 || 'Enter a name.' })}
          id="save-name"
          className="border-shade h-6 min-w-0 flex-1 border border-r-white border-b-white bg-white px-2"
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
        <Button type="submit" disabled={isSubmitting} onKeyDown={closeOnEscape}>
          OK
        </Button>
        <Button id="save-cancel" size="icon" aria-label="Cancel" onClick={close} onKeyDown={closeOnEscape}>
          <PixelIcon name="close" />
        </Button>
      </form>
      {errorMessage ? (
        <NoticeMessage id={saveErrorId} className="mt-1" role="alert">
          {errorMessage}
        </NoticeMessage>
      ) : null}
    </>
  );
}
