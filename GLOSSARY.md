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
