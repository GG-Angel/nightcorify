# The effects chain holds effect units, and duplicates are allowed

Until now, the effects chain was a fixed list of the five effect types, each appearing exactly once, with its settings stored as flat keys such as `distortionMix`. To let people add and remove effects, we decided the chain holds **effect units**: placed copies of an effect type, each with its own settings. The same type may appear more than once, for example two distortions, or an EQ before and after the Hard Clipper. The chain may be empty and holds at most 8 units, because Reverb and EQ units are expensive to run.

## Considered options

- **Unique effects, add/remove only.** The settings keys could stay as they are, but you could never stack the same effect or put one effect on both sides of another.

## Consequences

- Settings are stored per unit, not per effect type, so the preset format changes. Presets saved in the old format are not converted and will fail validation.
- When more than one copy of a type is in the chain, units are labelled by position ("Distortion", "Distortion 2"). They have no names of their own.
