import { expect, it, vi } from 'vitest';
import { defaultMix, type Command, type PlayerState } from '@/utils/settings';
import { createMixSync } from '@/entrypoints/popup/mix-sync';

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
    const secondEdit = { ...firstEdit, settings: { ...firstEdit.settings, speed: 1.25 } };
    const latestEdit = { ...firstEdit, settings: { ...firstEdit.settings, speed: 1.5 } };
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

    pending.resolve({ ...firstEdit, phase: 'loading' });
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

it('coalesces pitch method, preservation, and speed edits without echoing reported choices', async () => {
  const { sync, sendCommand } = setup();
  const fallback: PlayerState = {
    ...defaultMix,
    enabled: true,
    phase: 'live',
    pitch: { method: 'speed-linked', available: true },
  };
  sendCommand.mockResolvedValue(fallback);
  await sync.connect();

  const pending = Promise.withResolvers<PlayerState>();
  sendCommand.mockReturnValueOnce(pending.promise);
  const poll = sync.sync();
  const preserved = { ...defaultMix, enabled: true, settings: { ...defaultMix.settings, preservePitch: true } };
  sync.commit(preserved);
  sync.commit(sync.mix, 'independent');
  sync.commit({ ...preserved, settings: { ...preserved.settings, speed: 1.5 } });
  pending.resolve(fallback);
  await poll;

  expect(sendCommand).toHaveBeenLastCalledWith(
    1,
    expect.objectContaining({
      type: 'nightcorify:set',
      settings: expect.objectContaining({ speed: 1.5, preservePitch: true }),
      pitchMethod: 'independent',
    }),
  );
  sync.commit({ ...sync.mix });
  expect(sendCommand.mock.lastCall?.[1]).toHaveProperty('pitchMethod', undefined);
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
