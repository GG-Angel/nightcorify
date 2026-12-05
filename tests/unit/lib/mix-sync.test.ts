import { expect, it, vi } from 'vitest';
import { defaultMix, type PlayerState } from '@/domain/state';
import { createMixSync } from '@/features/player/mix-sync';
import type { Command } from '@/extension/protocol';

const initialState: PlayerState = { ...defaultMix, phase: 'off' };

function setup() {
  const sendCommand = vi
    .fn<(tabId: number, command: Command) => Promise<PlayerState>>()
    .mockResolvedValue(initialState);
  const onMixChange = vi.fn();
  const onPlayerStatus = vi.fn();
  const onUnavailable = vi.fn();
  const sync = createMixSync({
    openTab: async () => 1,
    sendCommand,
    onMixChange,
    onPlayerStatus,
    onUnavailable,
  });
  return { sync, sendCommand, onMixChange, onPlayerStatus, onUnavailable };
}

it.each(['get', 'set'] as const)(
  'coalesces newer edits behind a pending %s and ignores its stale reply',
  async (kind) => {
    const { sync, sendCommand, onMixChange, onPlayerStatus } = setup();
    await sync.connect();
    onMixChange.mockClear();
    onPlayerStatus.mockClear();
    const pending = Promise.withResolvers<PlayerState>();
    const resent = Promise.withResolvers<PlayerState>();
    sendCommand.mockReturnValueOnce(pending.promise).mockReturnValueOnce(resent.promise);

    const firstEdit = { ...defaultMix, enabled: true };
    if (kind === 'get') void sync.sync();
    else sync.commit(firstEdit);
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
    expect(onMixChange).toHaveBeenLastCalledWith(latestEdit);
    onMixChange.mockClear();

    pending.resolve({ ...firstEdit, phase: 'gesture' });
    await pending.promise;
    expect(sync.mix).toEqual(latestEdit);
    expect(onMixChange).not.toHaveBeenCalled();
    expect(onPlayerStatus).not.toHaveBeenCalled();
    expect(sendCommand).toHaveBeenCalledTimes(3);
    expect(sendCommand).toHaveBeenLastCalledWith(1, { type: 'nightcorify:set', ...latestEdit });

    const confirmedState: PlayerState = { ...latestEdit, phase: 'live' };
    resent.resolve(confirmedState);
    await resent.promise;
    expect(onMixChange).toHaveBeenCalledWith(confirmedState);
    expect(onPlayerStatus).toHaveBeenCalledWith(confirmedState);
  },
);

it('adopts external mix changes on a poll with no pending edits', async () => {
  const { sync, sendCommand, onMixChange, onPlayerStatus } = setup();
  expect(await sync.connect()).toBe(true);
  const externalState: PlayerState = { ...defaultMix, enabled: true, phase: 'live' };
  sendCommand.mockResolvedValueOnce(externalState);

  await sync.sync();

  expect(sendCommand).toHaveBeenLastCalledWith(1, { type: 'nightcorify:get' });
  expect(sync.mix).toEqual(externalState);
  expect(onMixChange).toHaveBeenLastCalledWith(externalState);
  expect(onPlayerStatus).toHaveBeenLastCalledWith(externalState);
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
    onMixChange: vi.fn(),
    onPlayerStatus: vi.fn(),
    onUnavailable: vi.fn(),
  });
  const connection = sync.connect();
  sync.stop();
  opened.resolve(1);

  await expect(connection).resolves.toBe(false);
  expect(sendCommand).not.toHaveBeenCalled();
});

it('ignores a pending player response and discards queued edits after stop', async () => {
  const { sync, sendCommand, onMixChange, onPlayerStatus, onUnavailable } = setup();
  await sync.connect();
  const pending = Promise.withResolvers<PlayerState>();
  sendCommand.mockReturnValueOnce(pending.promise);
  const poll = sync.sync();
  sync.commit({ ...defaultMix, enabled: true });
  onMixChange.mockClear();
  onPlayerStatus.mockClear();

  sync.stop();
  pending.resolve(initialState);
  await poll;

  expect(sync.mix.enabled).toBe(true);
  expect(sendCommand).toHaveBeenCalledTimes(2);
  expect(onMixChange).not.toHaveBeenCalled();
  expect(onPlayerStatus).not.toHaveBeenCalled();
  expect(onUnavailable).not.toHaveBeenCalled();
});
