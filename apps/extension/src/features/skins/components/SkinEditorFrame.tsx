import { useId, useLayoutEffect, type JSX, type ReactNode, type RefObject } from 'react';

type SkinEditorFrameProps = Readonly<{
  heading: RefObject<HTMLHeadingElement | null>;
  title: string;
  back: () => void;
  backDisabled?: boolean;
  children: ReactNode;
}>;

export function SkinEditorFrame({ heading, title, back, backDisabled, children }: SkinEditorFrameProps): JSX.Element {
  const headingId = useId();

  useLayoutEffect(() => heading.current?.focus(), [heading]);

  return (
    <section aria-labelledby={headingId} className="@container flex grow flex-col">
      <button type="button" className="self-start underline underline-offset-2" disabled={backDisabled} onClick={back}>
        ← Skins
      </button>
      <h2 ref={heading} id={headingId} tabIndex={-1} className="sr-only">
        Edit “{title}”
      </h2>
      {children}
    </section>
  );
}
