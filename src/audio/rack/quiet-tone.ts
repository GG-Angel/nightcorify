// This module disables Tone.js logging before the effect chain loads Tone.js.

Reflect.set(globalThis, 'TONE_SILENCE_LOGGING', true);
