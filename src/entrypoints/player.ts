// This entry point packages the script that the popup injects to install the tab player.

import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { installPlayer } from '@/features/player/tab/tab-player-handler';

export default defineUnlistedScript(installPlayer);
