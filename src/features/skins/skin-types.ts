import type { ColorScheme } from './skin-colors';

export interface Skin {
  id: string;
  name: string;
  colors: ColorScheme;
  banner?: string | undefined;
  cover?: string | undefined;
}

export interface SkinImage {
  id?: string | undefined;
  blob: Blob;
}

export interface SkinDraft {
  name: string;
  colors: ColorScheme;
  banner?: SkinImage | undefined;
  cover?: SkinImage | undefined;
}

export type SkinImageSlot = 'banner' | 'cover';

export interface SkinEditorResult {
  skinId?: string | undefined;
  deleted?: string | undefined;
}
