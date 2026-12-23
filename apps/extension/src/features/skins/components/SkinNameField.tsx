import { skinNameMaxLength, uniqueSkinName } from '@nightcorify/formats/skins/skin-names';
import { NoticeMessage } from '@nightcorify/ui/components/NoticeMessage';
import { type JSX, useId } from 'react';

type SkinNameFieldProps = Readonly<{
  name: string;
  taken: ReadonlySet<string>;
  readOnly: boolean;
  change: (name: string) => void;
}>;

export function SkinNameField({ name, taken, readOnly, change }: SkinNameFieldProps): JSX.Element {
  const countId = useId();
  const messageId = useId();
  const trimmed = name.trim();
  const missing = trimmed === '';

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="relative">
        <input
          aria-label="Name"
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
