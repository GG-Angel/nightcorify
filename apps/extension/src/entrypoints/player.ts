// This entry point packages the script that the popup injects to install the tab player.

import type { UnlistedScriptDefinition } from 'wxt';
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { installPlayer } from '@/features/playback/tab/tab-player-handler';

const player: UnlistedScriptDefinition = defineUnlistedScript(installPlayer);
export default player;
