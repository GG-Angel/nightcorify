import { useId, useRef, useState, type JSX } from 'react';
import { Button } from '@/components/Button';
import { NoticeMessage } from '@/components/StatusLight';
import {
  checkSkinImage,
  maxSkinImageMegabytes,
  type SkinImageError,
  skinImageError,
  skinImageTypeNames,
  skinImageTypes,
} from '../skin-file';
import type { SkinImage } from '../skin-types';

const acceptedTypes = skinImageTypes.join(',');

const imageErrorMessage: Record<SkinImageError, (file: string) => string> = {
  [skinImageError.type]: (file) => `“${file}” isn’t a ${skinImageTypeNames} image.`,
  [skinImageError.size]: (file) => `“${file}” is larger than ${maxSkinImageMegabytes} MB.`,
};

type SkinImageFieldProps = Readonly<{
  label: string;
  image: SkinImage | undefined;
  change: (image: SkinImage | undefined) => void;
  disabled?: boolean;
}>;

export function SkinImageField({ label, image, change, disabled }: SkinImageFieldProps): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  const hintId = useId();
  const errorId = useId();
  const [error, setError] = useState<string | undefined>();

  function choose(file: File) {
    const problem = checkSkinImage(file);
    if (problem) {
      setError(imageErrorMessage[problem](file.name));
      return;
    }
    setError(undefined);
    change({ blob: file });
  }

  function remove() {
    setError(undefined);
    change(undefined);
    chooser.current?.focus();
  }

  return (
    <fieldset className="flex min-w-0 flex-col items-start gap-1" disabled={disabled}>
      <legend className="tracking-heading mb-1 uppercase">{label}</legend>
      <input
        ref={input}
        type="file"
        accept={acceptedTypes}
        hidden
        onChange={({ currentTarget }) => {
          const chosen = currentTarget.files?.[0];
          currentTarget.value = '';
          if (chosen) choose(chosen);
        }}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          ref={chooser}
          className="whitespace-nowrap"
          icon="chooseFile"
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          onClick={() => input.current?.click()}
        >
          Choose image…
        </Button>
        <Button className="whitespace-nowrap" icon="delete" disabled={!image} onClick={remove}>
          Remove
        </Button>
      </div>
      <p id={hintId} className="text-shade">
        {skinImageTypeNames}, up to {maxSkinImageMegabytes} MB.
      </p>
      <div role="alert">
        {error ? (
          <NoticeMessage id={errorId} className="wrap-anywhere">
            {error}
          </NoticeMessage>
        ) : null}
      </div>
    </fieldset>
  );
}
