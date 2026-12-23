import { ArrowDown } from 'pixelarticons/react/ArrowDown.js';
import { ArrowUp } from 'pixelarticons/react/ArrowUp.js';
import { Check } from 'pixelarticons/react/Check.js';
import { ChevronDown } from 'pixelarticons/react/ChevronDown.js';
import { ChevronLeft } from 'pixelarticons/react/ChevronLeft.js';
import { ChevronRight } from 'pixelarticons/react/ChevronRight.js';
import { ChevronsVertical } from 'pixelarticons/react/ChevronsVertical.js';
import { Close } from 'pixelarticons/react/Close.js';
import { Copy } from 'pixelarticons/react/Copy.js';
import { Download } from 'pixelarticons/react/Download.js';
import { ExternalLink } from 'pixelarticons/react/ExternalLink.js';
import { Folder } from 'pixelarticons/react/Folder.js';
import { MoreVertical } from 'pixelarticons/react/MoreVertical.js';
import { Music } from 'pixelarticons/react/Music.js';
import { Pencil } from 'pixelarticons/react/Pencil.js';
import { Plus } from 'pixelarticons/react/Plus.js';
import { Power } from 'pixelarticons/react/Power.js';
import { Refresh } from 'pixelarticons/react/Refresh.js';
import { Save } from 'pixelarticons/react/Save.js';
import { TextAlignJustify } from 'pixelarticons/react/TextAlignJustify.js';
import { Trash } from 'pixelarticons/react/Trash.js';
import { Undo } from 'pixelarticons/react/Undo.js';
import { Upload } from 'pixelarticons/react/Upload.js';
import type { JSX, SVGProps } from 'react';
import { cn } from '../lib/class-names';

type PixelArtIcon = (props: SVGProps<SVGSVGElement>) => JSX.Element;
type GridUnit = 0 | 1;
type IconEntry = Readonly<{ icon: PixelArtIcon; gridOffset?: Readonly<{ x: GridUnit; y: GridUnit }> }>;

// pixelarticons draw on a 24-unit grid, mostly in 2-unit pixels, so at 12px one
// icon pixel is one screen pixel: the pixel size of Departure Mono at 11px.
// Icons whose pixels start on odd units take a gridOffset: their viewBox starts
// one unit in on that axis, so every pixel lands on the screen grid instead of
// blurring across two. Power's stem and the trash lid's handle are one unit off
// while the rest of each icon is not, so no offset fits both; crispEdges snaps
// those parts to whole pixels.
export type PixelIconName =
  | 'menu'
  | 'close'
  | 'add'
  | 'previous'
  | 'next'
  | 'expand'
  | 'collapse'
  | 'dropdown'
  | 'sortAscending'
  | 'sortDescending'
  | 'sortNone'
  | 'dragHandle'
  | 'check'
  | 'pencil'
  | 'power'
  | 'import'
  | 'export'
  | 'delete'
  | 'chooseFile'
  | 'openTab'
  | 'reset'
  | 'save'
  | 'saveAs'
  | 'init'
  | 'music';

const icons: Record<PixelIconName, IconEntry> = {
  menu: { icon: TextAlignJustify, gridOffset: { x: 0, y: 1 } },
  close: { icon: Close, gridOffset: { x: 1, y: 1 } },
  add: { icon: Plus, gridOffset: { x: 1, y: 1 } },
  previous: { icon: ChevronLeft, gridOffset: { x: 0, y: 1 } },
  next: { icon: ChevronRight, gridOffset: { x: 0, y: 1 } },
  expand: { icon: ChevronRight, gridOffset: { x: 0, y: 1 } },
  collapse: { icon: ChevronDown, gridOffset: { x: 1, y: 0 } },
  dropdown: { icon: ChevronDown, gridOffset: { x: 1, y: 0 } },
  sortAscending: { icon: ArrowUp, gridOffset: { x: 1, y: 0 } },
  sortDescending: { icon: ArrowDown, gridOffset: { x: 1, y: 0 } },
  sortNone: { icon: ChevronsVertical, gridOffset: { x: 1, y: 0 } },
  dragHandle: { icon: MoreVertical, gridOffset: { x: 1, y: 1 } },
  check: { icon: Check },
  pencil: { icon: Pencil },
  power: { icon: Power },
  import: { icon: Download, gridOffset: { x: 1, y: 1 } },
  export: { icon: Upload, gridOffset: { x: 1, y: 1 } },
  delete: { icon: Trash },
  chooseFile: { icon: Folder },
  openTab: { icon: ExternalLink, gridOffset: { x: 1, y: 1 } },
  reset: { icon: Undo },
  save: { icon: Save },
  saveAs: { icon: Copy },
  init: { icon: Refresh, gridOffset: { x: 1, y: 0 } },
  music: { icon: Music },
};

type PixelIconProps = Readonly<{ name: PixelIconName; className?: string }>;

export function PixelIcon({ name, className }: PixelIconProps): JSX.Element {
  const { icon: Icon, gridOffset } = icons[name];
  return (
    <Icon
      viewBox={`${gridOffset?.x ?? 0} ${gridOffset?.y ?? 0} 24 24`}
      width={12}
      height={12}
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
      className={cn('flex-none', className)}
    />
  );
}
