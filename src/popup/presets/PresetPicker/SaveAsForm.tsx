import { useLayoutEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { warn } from '@/lib/log';
import { presetNameMaxLength } from '../../../features/presets/storage';

type SaveAsFormProps = Readonly<{
  initialName: string;
  save: (name: string) => Promise<boolean>;
  close: () => void;
  showingExport: boolean;
}>;

export function SaveAsForm({ initialName, save, close, showingExport }: SaveAsFormProps) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const viewVersion = useRef(0);
  useLayoutEffect(() => {
    active.current = true;
    input.current?.select();
    return () => {
      active.current = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (showingExport) viewVersion.current++;
  }, [showingExport]);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') close();
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    const submittedFrom = viewVersion.current;
    setSaving(true);
    setFailed(false);
    try {
      const saved = await save(trimmed);
      if (saved && active.current && submittedFrom === viewVersion.current) close();
    } catch (error) {
      warn('Could not store presets.', error);
      if (active.current) setFailed(true);
    } finally {
      if (active.current) setSaving(false);
    }
  }

  return (
    <>
      <form id="save-form" className="mt-0.75 flex gap-0.75" onSubmit={(event) => void submit(event)}>
        <input
          ref={input}
          id="save-name"
          className="h-6.5 min-w-0 flex-1 border border-t-shade border-r-white border-b-white border-l-shade bg-white px-1"
          type="text"
          aria-label="Preset name"
          aria-describedby={failed ? 'save-error' : undefined}
          placeholder="Preset name"
          maxLength={presetNameMaxLength}
          value={name}
          readOnly={saving}
          onChange={(event) => setName(event.currentTarget.value)}
          onKeyDown={closeOnEscape}
          required
        />
        <button className="key h-6.5 px-2.5" type="submit" disabled={saving} onKeyDown={closeOnEscape}>
          OK
        </button>
        <button
          id="save-cancel"
          className="key h-6.5 px-2.5"
          type="button"
          aria-label="Cancel"
          onClick={close}
          onKeyDown={closeOnEscape}
        >
          &#x2715;&#xfe0e;
        </button>
      </form>
      {failed && (
        <p id="save-error" className="mt-0.75 px-1" role="alert">
          Could not save presets. Try again.
        </p>
      )}
    </>
  );
}
