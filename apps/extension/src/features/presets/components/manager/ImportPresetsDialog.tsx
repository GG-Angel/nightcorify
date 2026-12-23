import { type JsonFileError, jsonFileError } from '@nightcorify/formats/lib/json-file';
import { readPresetFile } from '@nightcorify/formats/presets/preset-json';
import { numberDuplicateNames } from '@nightcorify/formats/presets/preset-names';
import type { PresetFileEntry, PresetName } from '@nightcorify/formats/presets/preset-types';
import { ImportFileDialog } from '@nightcorify/ui/components/ImportFileDialog';
import type { ImportFileRows } from '@nightcorify/ui/components/ImportForm';
import { TableLabel } from '@nightcorify/ui/components/TableLabel';
import { type JSX, useMemo } from 'react';
import { PresetTable } from './PresetTable';

const fileErrorMessage: Record<JsonFileError, (file: string) => string> = {
  [jsonFileError.read]: (file) => `Couldn’t read “${file}”. Try again.`,
  [jsonFileError.size]: (file) => `“${file}” is too large.`,
  [jsonFileError.format]: (file) => `“${file}” isn’t a preset file.`,
  [jsonFileError.empty]: (file) => `“${file}” has no presets.`,
  [jsonFileError.item]: (file) => `“${file}” has a damaged preset.`,
};

const nameKey = ({ mode, name }: Pick<PresetFileEntry, 'mode' | 'name'>) => `${mode}:${name}`;

type ImportRow = PresetFileEntry & PresetName & { key: string };
type ExistingPreset = PresetName & Pick<PresetFileEntry, 'mode'>;

async function readRows(file: File): Promise<ImportFileRows<ImportRow>> {
  const result = await readPresetFile(file);
  if (result.error) {
    return { error: fileErrorMessage[result.error](file.name) };
  }

  const rows = result.items.map((preset, index) => ({ ...preset, key: String(index) }));
  return { rows: numberDuplicateNames(rows, nameKey) };
}

type ImportPresetsDialogProps = Readonly<{
  open: boolean;
  existing: readonly ExistingPreset[];
  add: (presets: readonly PresetFileEntry[]) => Promise<string[]>;
  close: () => void;
  imported: (keys: string[]) => void;
}>;

export function ImportPresetsDialog({ open, existing, add, close, imported }: ImportPresetsDialogProps): JSX.Element {
  const existingNames = useMemo(() => new Set(existing.map(nameKey)), [existing]);

  return (
    <ImportFileDialog
      open={open}
      noun="preset"
      nouns="presets"
      note="Your saved presets do not change. A preset with a name that exists is added as a copy."
      read={readRows}
      renderTable={(table) => (
        <PresetTable
          {...table}
          label="Presets in file"
          renderName={(row) => (
            <>
              <span>{row.name}</span>
              {row.duplicateNumber !== undefined && <TableLabel>#{row.duplicateNumber}</TableLabel>}
              {existingNames.has(nameKey(row)) && (
                <TableLabel title="You already have a preset with this name">Exists</TableLabel>
              )}
            </>
          )}
        />
      )}
      add={add}
      close={close}
      imported={imported}
    />
  );
}
