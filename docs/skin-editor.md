# Skin editor

People can make their own skins: they pick a color for every color role, upload a banner and a cover, and share skins as files. The editor is its own settings section, called Skins, listed below Presets.

Terms used here are defined in [GLOSSARY.md](../GLOSSARY.md). The storage design is recorded in [ADR 0002](adr/0002-skin-images-in-indexeddb.md).

## Skins

- A skin has a name, a color scheme that sets all 20 color roles, an optional banner and an optional cover.
- The 4 built-in skins (Cassette, Night drive, Nightpunk, Ramune) cannot be changed. For now they have no banner and no cover.
- A user can keep up to 50 custom skins. A custom skin is made by copying another skin or by importing a skin file.
- Skin names follow the preset name rules: trimmed, the same maximum length, and a number added when a name is already taken.

## Skins section: the grid

- **Toolbar**
  - **Import…** opens an import dialog like the preset one: choose or drop one skin file, then pick which of its skins to import. All are selected at first, and names you already have are marked.
- **Cards** show built-in skins first, then custom skins in the order they were made.
  - A **New skin** card with a plus sign always ends the custom skins. It copies the active skin and opens the copy in the editor.
  - Each card shows the skin's cover, or a shared placeholder when it has none, with the name below.
  - Clicking a card makes that skin the active skin.
  - The active skin's card has a check badge and a highlighted border, and assistive technology announces it as selected.
- **Corner button** on each card
  - Custom skins show a pencil, which opens the skin in the editor.
  - Built-in skins show a copy button, which makes a custom copy and opens the copy in the editor.
  - The button appears on hover and whenever focus is inside the card, and is always visible on touch screens.
- **At the limit**: with 50 custom skins, the New skin card, the copy buttons and Import… are disabled, and a notice explains why.
- **Import results**
  - If the selection would take the user past 50 custom skins, Import is disabled and the dialog says how many skins fit.
  - The whole file is rejected, and no skin is added, if it can't be read, isn't a skin file, is larger than 15 MB, has no skins, or holds any invalid skin. This matches preset files.
  - A successful import is confirmed with a notice.

## Editor

The editor replaces the grid inside the Skins section. A "← Skins" link leads back to the grid.

- **Toolbar**: the name field, then **Discard**, **Save** and a menu with **Export** and **Delete…**.
  - A dot after the name marks unsaved changes. Save is only enabled when there is something to save, and shows a check for a moment after saving.
  - An **Active** tag follows the name when the skin is the active one.
- **Tabs** on the left, with the previews beside them. A tab that is taller than the previews scrolls on its own.
  - **Colors**: every color role as a swatch with its name, in four groups. Each swatch opens the browser's color picker, and takes solid colors only.
    - Window: desk, chrome, bar, bar text, title, line, drop
    - Panel: panel, text, shade, groove
    - Controls: button, ink, bevel, on, on-ink, thumb, focus
    - Status: live, notice
  - **Images**: the banner slot, then the cover slot. Each image is cropped to fill its frame, and a Position slider shifts it inside the frame.
    - Each accepts a PNG, JPEG, GIF or WebP file up to 5 MB, and has a button to remove the image.
    - Images are kept exactly as uploaded and cropped to fill their frame. There is no crop tool.
- **Previews**: a non-interactive mockup of the popup in the draft colors with the banner, and the skin's card with the cover. Several roles, such as thumb, groove and live, never appear on the settings page, so the popup preview is the only place to see them.

### Drafts

- Changes are a draft until saved.
- While the editor is open, the settings page shows the draft colors. When the editor closes, the page goes back to the active skin.
- Saving does not change which skin is active. Saving the active skin updates every open popup right away.
- Leaving with unsaved changes asks whether to **Save**, **Discard** or **Keep editing**.
- Deleting a skin asks for confirmation. Deleting the active skin switches to Cassette.

## Popup

- The Skin menu lists up to 5 pinned skins, in a fixed order, so choosing a skin never shifts the menu.
  - By default the pinned skins are the built-in skins. Pinning other skins comes later.
  - The active skin is marked with a check, as today.
  - Long names are cut off with an ellipsis, and the full name shows as a tooltip on hover.
- **Manage presets…** becomes **Open settings…**, a single item that opens the settings page, where every skin can be found in the Skins section.
- The banner strip keeps its 80px height. With no banner it is filled with the skin's panel color, so switching skins never changes the popup's height.
- The Miku and Neko images are removed from the extension.

## Skin files

- A file holds a format version and a list of skins, in JSON, like a preset file. A single skin is a list of one.
- Each skin in the list has its name, a hex color for every color role, and its banner and cover embedded as data URLs, each with its position.
- A file may be at most 15 MB.

## Not in this version

- Editing built-in skins in place
- Exporting several skins to one file (the file format already allows it)
- Using images from web URLs
- A crop or resize tool
- Transparent colors
- Generating a color scheme from a few base colors
