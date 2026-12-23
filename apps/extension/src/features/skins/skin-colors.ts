import * as v from 'valibot';

const hexColorPattern = /^#[\da-f]{6}$/i;
const HexColorSchema = v.pipe(v.string(), v.regex(hexColorPattern), v.toLowerCase());

export const colorRoleGroups = [
  { name: 'Window', roles: ['desk', 'chrome', 'bar', 'bar-text', 'title', 'line', 'drop'] },
  { name: 'Panel', roles: ['panel', 'text', 'shade', 'groove'] },
  { name: 'Controls', roles: ['button', 'ink', 'bevel', 'on', 'on-ink', 'thumb', 'focus'] },
  { name: 'Status', roles: ['live', 'notice'] },
] as const;
export type ColorRole = (typeof colorRoleGroups)[number]['roles'][number];
export type ColorScheme = Readonly<Record<ColorRole, string>>;

export const ColorSchemeSchema: v.GenericSchema<unknown, ColorScheme> = v.object({
  desk: HexColorSchema,
  chrome: HexColorSchema,
  bar: HexColorSchema,
  'bar-text': HexColorSchema,
  title: HexColorSchema,
  line: HexColorSchema,
  drop: HexColorSchema,
  panel: HexColorSchema,
  text: HexColorSchema,
  shade: HexColorSchema,
  groove: HexColorSchema,
  button: HexColorSchema,
  ink: HexColorSchema,
  bevel: HexColorSchema,
  on: HexColorSchema,
  'on-ink': HexColorSchema,
  thumb: HexColorSchema,
  focus: HexColorSchema,
  live: HexColorSchema,
  notice: HexColorSchema,
});

export const colorRoles: readonly ColorRole[] = colorRoleGroups.flatMap(({ roles }) => roles);

export const colorRoleLabel = (role: ColorRole): string => role.replace('-', ' ');

export const sameColors = (a: ColorScheme, b: ColorScheme): boolean => colorRoles.every((role) => a[role] === b[role]);
