import { type JsonFileError, jsonFileError } from '@nightcorify/formats/lib/json-file';
import { maxSkinFileMegabytes, readSkinFile, type SkinFileEntry } from '@nightcorify/formats/skins/skin-file';
import type { Skin } from '@nightcorify/formats/skins/skin-types';
import { CheckTable, checkTableHeadingClass } from '@nightcorify/ui/components/CheckTable';
import { ImportFileDialog } from '@nightcorify/ui/components/ImportFileDialog';
import type { ImportFileRows } from '@nightcorify/ui/components/ImportForm';
import { TableLabel } from '@nightcorify/ui/components/TableLabel';
import type { JSX } from 'react';

const fileErrorMessage: Record<JsonFileError, (file: string) => string> = {
  [jsonFileError.read]: (file) => `Couldn’t read “${file}”. Try again.`,
  [jsonFileError.size]: (file) => `“${file}” is larger than ${maxSkinFileMegabytes} MB.`,
  [jsonFileError.format]: (file) => `“${file}” isn’t a skin file.`,
  [jsonFileError.empty]: (file) => `“${file}” has no skins.`,
  [jsonFileError.item]: (file) => `“${file}” has a damaged skin.`,
};

function roomMessage(room: number) {
  if (room === 0) {
    return 'No more skins fit. Delete some first.';
  }

  const fits = room === 1 ? 'skin fits' : 'skins fit';
  return `Only ${room} more ${fits}.`;
}

type SkinRow = SkinFileEntry & { key: string };

async function readRows(file: File): Promise<ImportFileRows<SkinRow>> {
  const result = await readSkinFile(file);
  if (result.error) {
    return { error: fileErrorMessage[result.error](file.name) };
  }

  return { rows: result.items.map((skin, index) => ({ ...skin, key: String(index) })) };
}

type ImportSkinsDialogProps = Readonly<{
  open: boolean;
  existingNames: ReadonlySet<string>;
  room: number;
  add: (skins: readonly SkinFileEntry[]) => Promise<Skin[]>;
  close: () => void;
  imported: (skins: readonly Skin[]) => void;
}>;

export function ImportSkinsDialog({
  open,
  existingNames,
  room,
  add,
  close,
  imported,
}: ImportSkinsDialogProps): JSX.Element {
  return (
    <ImportFileDialog
      open={open}
      noun="skin"
      nouns="skins"
      note="Your skins stay as they are. Taken names get a number."
      read={readRows}
      selectionProblem={(count) => (count > room ? roomMessage(room) : undefined)}
      renderTable={(table) => (
        <CheckTable
          {...table}
          label="Skins in file"
          nouns="skins"
          columnCount={1}
          headings={
            <th scope="col" className={checkTableHeadingClass}>
              Name
            </th>
          }
          rowLabel={({ name }) => name}
          renderCells={({ name }) => (
            <td className="wrap-anywhere">
              <span>{name}</span>
              {existingNames.has(name) && <TableLabel title="You have a skin with this name">Exists</TableLabel>}
            </td>
          )}
        />
      )}
      add={add}
      close={close}
      imported={imported}
    />
  );
}
