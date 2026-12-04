import { warn } from '@/lib/log';
import type { LimitedSettings, Settings } from '@/model/settings';
import { getPopupElement } from '../shared/get-popup-element';

type ExportPreset =
  { name: string; mode: 'full'; settings: Settings } | { name: string; mode: 'limited'; settings: LimitedSettings };

const controlsLabel = { full: 'Full', limited: 'Limited' };

function downloadPresets(presets: ExportPreset[]) {
  const file = {
    version: 1,
    presets: Object.fromEntries(
      presets.filter((preset) => preset.mode === 'full').map(({ name, settings }) => [name, settings]),
    ),
    limitedPresets: Object.fromEntries(
      presets.filter((preset) => preset.mode === 'limited').map(({ name, settings }) => [name, settings]),
    ),
  };
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nightcorify-presets.json';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function bindPresetExport(readPresets: () => ExportPreset[]) {
  const main = getPopupElement('popup-main', HTMLElement);
  const menu = getPopupElement('menu', HTMLDivElement);
  const open = getPopupElement('open-preset-export', HTMLButtonElement);
  const page = getPopupElement('preset-export', HTMLElement);
  const title = getPopupElement('preset-export-title', HTMLHeadingElement);
  const form = getPopupElement('preset-export-form', HTMLFormElement);
  const grid = getPopupElement('preset-export-grid', HTMLElement);
  const body = getPopupElement('preset-export-rows', HTMLTableSectionElement);
  const all = getPopupElement('preset-export-all', HTMLInputElement);
  const cancel = getPopupElement('preset-export-cancel', HTMLButtonElement);
  const submit = getPopupElement('preset-export-submit', HTMLButtonElement);
  const errorMessage = getPopupElement('preset-export-error', HTMLParagraphElement);
  const headers = form.querySelectorAll('th:has([data-sort])');
  let sortByControls = false;
  let descending = false;

  function makeRow(preset: ExportPreset, index: number) {
    const row = body.insertRow();
    const checkbox = document.createElement('input');
    const label = document.createElement('label');
    checkbox.type = 'checkbox';
    checkbox.className = 'preset-export-check';
    checkbox.id = `preset-export-option-${index}`;
    label.htmlFor = checkbox.id;
    label.textContent = preset.name;
    row.insertCell().append(checkbox);
    row.insertCell().append(label);
    const controls = row.insertCell();
    controls.id = `${checkbox.id}-mode`;
    controls.textContent = controlsLabel[preset.mode];
    checkbox.setAttribute('aria-describedby', controls.id);
    return { preset, checkbox, row };
  }

  let rows: ReturnType<typeof makeRow>[] = [];
  const selected = () => rows.filter(({ checkbox }) => checkbox.checked);

  function updateSelection() {
    const count = selected().length;
    all.disabled = !rows.length;
    all.checked = count > 0 && count === rows.length;
    all.indeterminate = count > 0 && count < rows.length;
    all.title = all.checked ? 'Deselect all presets' : 'Select all presets';
    all.setAttribute('aria-label', all.title);
    submit.disabled = count === 0;
    const noun = count === 1 ? 'preset' : 'presets';
    submit.textContent = count ? `Export ${count} ${noun}` : 'Export';
  }

  function sortRows() {
    const direction = descending ? -1 : 1;
    rows.sort(({ preset: a }, { preset: b }) => {
      const byName = a.name.localeCompare(b.name);
      if (!sortByControls) return direction * byName;
      return direction * a.mode.localeCompare(b.mode) || byName;
    });
    for (const { row } of rows) body.append(row);
  }

  function close() {
    page.hidden = true;
    main.hidden = false;
    main.querySelector<HTMLButtonElement>('[popovertarget="menu"]')?.focus();
  }

  open.addEventListener('click', () => {
    menu.hidePopover();
    errorMessage.hidden = true;
    body.replaceChildren();
    rows = readPresets().map((preset, index) => makeRow(preset, index));
    if (rows.length) sortRows();
    else {
      const cell = body.insertRow().insertCell();
      cell.colSpan = 3;
      cell.textContent = 'No saved presets to export.';
    }
    updateSelection();
    main.hidden = true;
    page.hidden = false;
    grid.scrollTop = 0;
    title.focus();
  });

  headers.forEach((header) => {
    const button = header.querySelector('button');
    button?.addEventListener('click', () => {
      descending = header.getAttribute('aria-sort') === 'ascending';
      sortByControls = button.dataset.sort === 'controls';
      headers.forEach((column) => column.removeAttribute('aria-sort'));
      header.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      sortRows();
    });
  });

  all.addEventListener('change', () => {
    for (const { checkbox } of rows) checkbox.checked = all.checked;
    updateSelection();
  });
  body.addEventListener('change', updateSelection);
  cancel.addEventListener('click', close);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const presets = selected().map(({ preset }) => preset);
    if (!presets.length) return;
    try {
      downloadPresets(presets);
    } catch (error) {
      warn('Could not export presets.', error);
      errorMessage.hidden = false;
      return;
    }
    close();
  });
  open.disabled = false;
}
