export function getPopupElement<T extends Element>(id: string, elementClass: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof elementClass)) throw new Error(`Missing popup element: ${id}`);
  return element;
}
