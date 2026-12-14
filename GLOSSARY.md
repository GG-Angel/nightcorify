# Nightcorify

A browser extension that re-plays a tab's audio faster, with an effects chain on top.

## Effects

**Effect type**:
A kind of processing the extension offers: Tape, Distortion, EQ, Reverb or Hard Clipper.
_Avoid_: Effect (when the kind is meant, not a placed copy)

**Effect unit**:
One placed copy of an effect type in the effects chain, with its own settings. A chain can hold several units of the same effect type.
_Avoid_: Effect, panel, slot

**Effects chain**:
The ordered list of effect units the audio passes through, first to last. It may be empty.
_Avoid_: Rack, pipeline

**Off**:
An effect unit that stays in the effects chain, with its settings kept, but lets audio pass through unchanged.
_Avoid_: Bypassed, disabled, muted

**Remove**:
Taking an effect unit out of the effects chain, along with its settings.
_Avoid_: Delete, turn off

## Skins

**Skin**:
A named look for the extension: a color scheme, plus an optional banner and cover.
_Avoid_: Theme, scheme (when the whole look is meant)

**Built-in skin**:
A skin that ships with the extension and cannot be changed.
_Avoid_: Default skin, preset skin

**Custom skin**:
A skin the user made, by duplicating another skin or importing a skin file.
_Avoid_: User skin, my skin

**Pinned skin**:
One of up to 5 skins listed in the popup's Skin menu. The built-in skins are pinned by default.
_Avoid_: Favorite, recent skin

**Color scheme**:
The colors a skin assigns to every color role.
_Avoid_: Palette, theme

**Color role**:
A named place where a color appears, such as desk, bar or thumb. Every color scheme sets every color role.
_Avoid_: Color variable, token

**Banner**:
The image a skin shows at the top of the popup. Built-in skins have none.
_Avoid_: Header image, hero

**Cover**:
The image that stands for a skin in the skin grid. It is separate from the banner.
_Avoid_: Thumbnail, preview, artwork

**Settings section**:
One page of the settings, listed in the settings navigation, such as Presets or Skins.
_Avoid_: Tab (that word means a browser tab)
