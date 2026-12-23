import { centeredImagePosition, imagePositionLimits } from '@nightcorify/formats/skins/image-position';
import {
  checkSkinImage,
  maxSkinImageMegabytes,
  type SkinImageError,
  skinImageError,
  skinImageTypeNames,
  skinImageTypes,
} from '@nightcorify/formats/skins/skin-file';
import type { SkinImage } from '@nightcorify/formats/skins/skin-types';
import { Button } from '@nightcorify/ui/components/Button';
import { NoticeMessage } from '@nightcorify/ui/components/NoticeMessage';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { cn } from '@nightcorify/ui/lib/class-names';
import { type JSX, useId, useRef, useState } from 'react';
import { AudioSettingSlider } from '@/components/AudioSettingSlider';
import { useObjectUrl } from '../hooks/use-skin-image';
import { FadeInImage } from './FadeInImage';
import { skinGroupHeadingClass } from './skin-group-heading';

const acceptedTypes = skinImageTypes.join(',');
const formatPosition = (position: number) => `${position}%`;

const imageErrorMessage: Record<SkinImageError, (file: string) => string> = {
  [skinImageError.type]: (file) => `“${file}” isn’t a ${skinImageTypeNames} image.`,
  [skinImageError.size]: (file) => `“${file}” is larger than ${maxSkinImageMegabytes} MB.`,
};

type SkinImageFieldProps = Readonly<{
  label: string;
  frameClassName: string;
  image: SkinImage | undefined;
  change: (image: SkinImage | undefined) => void;
  disabled?: boolean;
}>;

export function SkinImageField({ label, frameClassName, image, change, disabled }: SkinImageFieldProps): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  const hintId = useId();
  const errorId = useId();
  const positionId = useId();
  const [error, setError] = useState<string | undefined>();
  const url = useObjectUrl(image?.blob);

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
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className={skinGroupHeadingClass}>{label}</legend>
      <input
        ref={input}
        type="file"
        accept={acceptedTypes}
        hidden
        onChange={({ currentTarget }) => {
          const chosen = currentTarget.files?.[0];
          currentTarget.value = '';
          if (chosen) {
            choose(chosen);
          }
        }}
      />
      <div className="mt-2 flex flex-col items-start gap-2">
        <div
          className={cn(
            'relative grid flex-none place-items-center overflow-hidden',
            url ? 'border-line border' : 'border-shade text-shade border border-dashed',
            frameClassName,
          )}
        >
          {url ? (
            <FadeInImage className="absolute inset-0 size-full object-cover" src={url} position={image?.position} />
          ) : (
            <PixelIcon name="chooseFile" />
          )}
        </div>
        <div className="grid-cols-stacked-slider grid w-full items-center gap-x-2 gap-y-1">
          <AudioSettingSlider
            id={positionId}
            label="Position"
            hint="Shift the image inside its frame."
            value={image?.position ?? centeredImagePosition}
            limits={imagePositionLimits}
            neutral={centeredImagePosition}
            format={formatPosition}
            change={(position) => image && change({ ...image, position })}
            disabled={!image}
            stacked
          />
        </div>
        <div className="flex min-w-0 flex-col items-start gap-1">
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
        </div>
      </div>
    </fieldset>
  );
}
