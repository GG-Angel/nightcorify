import { initLimitedSettings } from '@nightcorify/formats/domain/mix-settings';
import type { PlayerState } from '@nightcorify/formats/domain/player-state';
import { expect, it, vi } from 'vitest';
import { defaultMix } from '@/features/playback/default-player-mix';
import type { Command } from '@/features/playback/player-message-protocol';
import { createMixSync } from '@/features/playback/popup/player-mix-sync';

const initialState: PlayerState = { ...defaultMix, phase: 'off' };

function setup() {
  const sendCommand = vi
    .fn<(tabId: number, command: Command) => Promise<PlayerState>>()
    .mockResolvedValue(initialState);
  const onEdit = vi.fn();
  const onPlayerState = vi.fn();
  const onUnavailable = vi.fn();
  const sync = createMixSync({
    openTab: async () => 1,
    sendCommand,
    onEdit,
    onPlayerState,
    onUnavailable,
  });
  return { sync, sendCommand, onEdit, onPlayerState, onUnavailable };
}

it.each(['get', 'set'] as const)(
  'coalesces newer edits behind a pending %s and ignores its stale reply',
  async (kind) => {
    const { sync, sendCommand, onEdit, onPlayerState } = setup();
    await sync.connect();
    onPlayerState.mockClear();
    const pending = Promise.withResolvers<PlayerState>();
    const resent = Promise.withResolvers<PlayerState>();
    sendCommand.mockReturnValueOnce(pending.promise).mockReturnValueOnce(resent.promise);

    const firstEdit = { ...defaultMix, enabled: true };
    if (kind === 'get') {
      void sync.sync();
    } else {
      sync.commit(firstEdit);
    }

    const secondEdit = { ...firstEdit, settings: { ...firstEdit.settings, preservePitch: true } };
    const latestEdit = { ...secondEdit, settings: { ...secondEdit.settings, speed: 1.5 } };
    sync.commit(secondEdit);
    sync.commit(latestEdit);
    await sync.sync();
    expect(sendCommand).toHaveBeenCalledTimes(2);
    expect(sendCommand).toHaveBeenLastCalledWith(
      1,
      kind === 'get' ? { type: 'nightcorify:get' } : { type: 'nightcorify:set', ...firstEdit },
    );
    expect(onEdit).toHaveBeenLastCalledWith(latestEdit);
    onEdit.mockClear();

    pending.resolve({ ...firstEdit, phase: 'gesture' });
    await pending.promise;
    expect(sync.mix).toEqual(latestEdit);
    expect(onEdit).not.toHaveBeenCalled();
    expect(onPlayerState).not.toHaveBeenCalled();
    expect(sendCommand).toHaveBeenCalledTimes(3);
    expect(sendCommand).toHaveBeenLastCalledWith(1, { type: 'nightcorify:set', ...latestEdit });

    const confirmedState: PlayerState = { ...latestEdit, phase: 'live' };
    resent.resolve(confirmedState);
    await resent.promise;
    expect(sync.mix).toBe(confirmedState);
    expect(onPlayerState).toHaveBeenCalledWith(confirmedState);
  },
);

it.each([initialState, { ...initialState, mode: 'limited', settings: initLimitedSettings }] satisfies PlayerState[])(
  'keeps the confirmed snapshot on an unchanged $mode poll',
  async (state) => {
    const { sync, sendCommand, onPlayerState } = setup();
    sendCommand.mockResolvedValueOnce(state).mockResolvedValueOnce(structuredClone(state));
    await sync.connect();
    onPlayerState.mockClear();

    await sync.sync();

    expect(sync.mix).toBe(state);
    expect(onPlayerState).not.toHaveBeenCalled();
  },
);

it('publishes an edit acknowledgment even if it matches the previous confirmed state', async () => {
  const { sync, sendCommand, onPlayerState } = setup();
  await sync.connect();
  onPlayerState.mockClear();
  const pending = Promise.withResolvers<PlayerState>();
  sendCommand.mockReturnValueOnce(pending.promise);

  sync.commit(structuredClone(initialState));
  const acknowledgment = structuredClone(initialState);
  pending.resolve(acknowledgment);
  await pending.promise;

  expect(sync.mix).toBe(acknowledgment);
  expect(onPlayerState).toHaveBeenCalledExactlyOnceWith(acknowledgment);
});

it('publishes actual-speed changes even when the mix is unchanged', async () => {
  const { sync, sendCommand, onPlayerState } = setup();
  const state = { ...initialState, phase: 'live', actual: { speed: 1 } } satisfies PlayerState;
  sendCommand.mockResolvedValueOnce(state);
  await sync.connect();
  onPlayerState.mockClear();
  const next = { ...state, actual: { speed: 1.25 } };
  sendCommand.mockResolvedValueOnce(next);

  await sync.sync();

  expect(onPlayerState).toHaveBeenCalledExactlyOnceWith(next);
});

it('adopts external mix changes on a poll with no pending edits', async () => {
  const { sync, sendCommand, onPlayerState } = setup();
  expect(await sync.connect()).toBe(true);
  const externalState: PlayerState = { ...defaultMix, enabled: true, phase: 'live' };
  sendCommand.mockResolvedValueOnce(externalState);

  await sync.sync();

  expect(sendCommand).toHaveBeenLastCalledWith(1, { type: 'nightcorify:get' });
  expect(sync.mix).toEqual(externalState);
  expect(onPlayerState).toHaveBeenLastCalledWith(externalState);
});

it('reports a lost tab once and stops sending even if there is a queued edit', async () => {
  const { sync, sendCommand, onUnavailable } = setup();
  await sync.connect();
  const pending = Promise.withResolvers<PlayerState>();
  sendCommand.mockReturnValueOnce(pending.promise);
  const poll = sync.sync();
  sync.commit({ ...defaultMix, enabled: true });

  const error = new Error('Tab closed');
  pending.reject(error);
  await poll;
  await sync.sync();

  expect(onUnavailable).toHaveBeenCalledExactlyOnceWith(error);
  expect(sendCommand).toHaveBeenCalledTimes(2);
});

it('does not send an initial command if the popup closes during tab discovery', async () => {
  const opened = Promise.withResolvers<number>();
  const sendCommand = vi.fn().mockResolvedValue(initialState);
  const sync = createMixSync({
    openTab: () => opened.promise,
    sendCommand,
    onEdit: vi.fn(),
    onPlayerState: vi.fn(),
    onUnavailable: vi.fn(),
  });
  const connection = sync.connect();
  sync.stop();
  opened.resolve(1);

  await expect(connection).resolves.toBe(false);
  expect(sendCommand).not.toHaveBeenCalled();
});

it('ignores a pending player response and discards queued edits after stop', async () => {
  const { sync, sendCommand, onEdit, onPlayerState, onUnavailable } = setup();
  await sync.connect();
  const pending = Promise.withResolvers<PlayerState>();
  sendCommand.mockReturnValueOnce(pending.promise);
  const poll = sync.sync();
  sync.commit({ ...defaultMix, enabled: true });
  onEdit.mockClear();
  onPlayerState.mockClear();

  sync.stop();
  pending.resolve(initialState);
  await poll;

  expect(sync.mix.enabled).toBe(true);
  expect(sendCommand).toHaveBeenCalledTimes(2);
  expect(onEdit).not.toHaveBeenCalled();
  expect(onPlayerState).not.toHaveBeenCalled();
  expect(onUnavailable).not.toHaveBeenCalled();
});
