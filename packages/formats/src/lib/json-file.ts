import * as v from 'valibot';

export const jsonFileError = {
  read: 'read',
  size: 'size',
  format: 'format',
  empty: 'empty',
  item: 'item',
} as const;
export type JsonFileError = (typeof jsonFileError)[keyof typeof jsonFileError];

export interface JsonListFormat<Item> {
  maxBytes: number;
  list: v.GenericSchema<unknown, unknown[]>;
  item: v.GenericSchema<unknown, Item>;
}

export async function readJsonListFile<Item>(
  file: Blob,
  { maxBytes, list, item }: JsonListFormat<Item>,
): Promise<{ items: Item[]; error?: never } | { error: JsonFileError }> {
  if (file.size > maxBytes) {
    return { error: jsonFileError.size };
  }

  let text: string;
  try {
    text = await file.text();
  } catch {
    return { error: jsonFileError.read };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: jsonFileError.format };
  }
  const parsed = v.safeParse(list, data);
  if (!parsed.success) {
    return { error: jsonFileError.format };
  }

  if (!parsed.output.length) {
    return { error: jsonFileError.empty };
  }

  const items = v.safeParse(v.array(item), parsed.output);
  return items.success ? { items: items.output } : { error: jsonFileError.item };
}

export function jsonFileBlob(data: unknown, maxBytes: number): Blob | undefined {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' });
  return blob.size > maxBytes ? undefined : blob;
}
