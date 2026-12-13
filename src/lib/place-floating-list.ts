const preferredListHeightPx = 150;
const listViewportGapPx = 2;

// Opens on the preferred side of the trigger, unless that side is short of room and the other has more.
export function placeFloatingList(list: HTMLElement, trigger: HTMLElement, prefer: 'above' | 'below'): void {
  const { top: spaceAbove, bottom, left, width } = trigger.getBoundingClientRect();
  const viewportHeight = document.documentElement.clientHeight;
  const spaceBelow = viewportHeight - bottom;
  const opensAbove =
    prefer === 'below'
      ? spaceBelow < Math.min(preferredListHeightPx, spaceAbove)
      : spaceAbove >= Math.min(preferredListHeightPx, spaceBelow);

  const { style } = list;
  style.left = `${left}px`;
  style.width = `${width}px`;
  style.top = opensAbove ? 'auto' : `${bottom}px`;
  style.bottom = opensAbove ? `${viewportHeight - spaceAbove}px` : 'auto';
  style.maxHeight = `${(opensAbove ? spaceAbove : spaceBelow) - listViewportGapPx}px`;
}
