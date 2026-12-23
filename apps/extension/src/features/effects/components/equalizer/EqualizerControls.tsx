import { type EqSettings, eqMatches } from '@nightcorify/formats/domain/equalizer-settings';
import { type EqUnit, effectType } from '@nightcorify/formats/domain/mix-settings';
import { warn } from '@nightcorify/ui/lib/log';
import { type JSX, useEffect, useState } from 'react';
import type { EditUnit } from '../EffectControls';
import { EffectPanel } from '../EffectPanel';

type EqualizerLoad =
  | { status: 'loading' }
  | { status: 'ready'; component: typeof import('./EqualizerEditor').EqualizerEditor }
  | { status: 'failed' };

type EqualizerControlsProps = Readonly<{
  unit: EqUnit;
  title: string;
  disabled: boolean;
  sampleRate?: number | undefined;
  editUnit: EditUnit;
}>;

export function EqualizerControls({
  unit,
  title,
  sampleRate,
  disabled,
  editUnit,
}: EqualizerControlsProps): JSX.Element {
  const [load, setLoad] = useState<EqualizerLoad>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    void import('./EqualizerEditor').then(
      (editorModule) => {
        if (active) {
          setLoad({ status: 'ready', component: editorModule.EqualizerEditor });
        }
      },
      (error: unknown) => {
        if (!active) {
          return;
        }

        warn('Could not load EQ controls.', error);
        setLoad({ status: 'failed' });
      },
    );

    return () => {
      active = false;
    };
  }, []);

  if (load.status !== 'ready') {
    const failed = load.status === 'failed';
    return (
      <EffectPanel role={failed ? 'alert' : 'status'}>
        {failed ? 'Could not load EQ controls. Reopen the popup to try again.' : 'Loading EQ controls…'}
      </EffectPanel>
    );
  }

  function updateEq(update: (eq: EqSettings) => EqSettings) {
    editUnit((current) => {
      if (current.type !== effectType.eq) {
        return current;
      }

      const next = update(current);
      return eqMatches(next, current) ? current : { ...current, ...next };
    });
  }

  const EqualizerEditor = load.component;

  return (
    <EqualizerEditor
      idPrefix={unit.id}
      title={title}
      eq={unit}
      sampleRate={sampleRate}
      disabled={disabled}
      update={updateEq}
    />
  );
}
