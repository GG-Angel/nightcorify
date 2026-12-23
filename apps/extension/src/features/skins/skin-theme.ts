import { type ColorScheme, colorRoles } from '@nightcorify/formats/skins/skin-colors';

let skinColors: ColorScheme | undefined;
let draftColors: ColorScheme | undefined;

function paint(colors: ColorScheme | undefined) {
  const { style } = document.documentElement;
  for (const role of colorRoles) {
    if (colors) {
      style.setProperty(`--color-${role}`, colors[role]);
    } else {
      style.removeProperty(`--color-${role}`);
    }
  }
}

export function showSkinColors(colors: ColorScheme): void {
  skinColors = colors;
  if (!draftColors) {
    paint(colors);
  }
}

export function showDraftColors(colors: ColorScheme | undefined): void {
  draftColors = colors;
  paint(colors ?? skinColors);
}
