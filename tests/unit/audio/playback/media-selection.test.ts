import { afterEach, expect, it, vi } from 'vitest';
import { MediaSelection } from '@/audio/playback/media-element-selection';

afterEach(() => vi.unstubAllGlobals());

it('keeps the active audible player and restores its original settings when another takes over', () => {
  const first = {
    currentSrc: 'https://example.test/first.mp3',
    readyState: 1,
    paused: false,
    volume: 1,
    playbackRate: 1.1,
    preservesPitch: true,
  };
  const second = { ...first, currentSrc: 'https://example.test/second.mp3', paused: true, playbackRate: 0.9 };
  vi.stubGlobal('HTMLMediaElement', { HAVE_METADATA: 1 });
  vi.stubGlobal('document', { querySelectorAll: () => [second, first] });
  const selection = new MediaSelection(() => {});

  expect(selection.refresh(true).media).toBe(first);
  first.playbackRate = 1.5;
  first.preservesPitch = false;
  second.paused = false;
  expect(selection.refresh(true)).toEqual({ media: first, changed: false });

  first.paused = true;
  expect(selection.refresh(true)).toEqual({ media: second, changed: true });
  expect(first).toMatchObject({ playbackRate: 1.1, preservesPitch: true });

  second.playbackRate = 1.5;
  selection.refresh(false);
  expect(second.playbackRate).toBe(0.9);
});
