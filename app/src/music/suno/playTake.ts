import type { DemoInfo } from '../demoStore';
import { isKept } from '../demoStore';
import type { DemoPlayerControls } from '../playerMath';
import { streamUrl } from './config';
import { sunoAuth } from './deviceSuno';
import { SunoError } from './sunoClient';
import { sunoMessage } from './sunoSongs';

/**
 * Play or pause any demo: from its file, or from Suno for a take that is not on this device. Gives a message when a
 * take cannot start.
 */
export async function playDemo(player: DemoPlayerControls, demo: DemoInfo, path: string): Promise<string | null> {
  if (isKept(demo) || !demo.suno) {
    player.toggle(demo.id, path);
    return null;
  }
  const uri = streamUrl(demo.suno.clipId);
  // Loaded already: pause or play on, with no new sign-in.
  if (player.playback.current === demo.id) {
    player.toggleStream(demo.id, { uri, headers: {} });
    return null;
  }
  let token: string | null;
  try {
    token = await sunoAuth.token();
  } catch {
    return sunoMessage(new SunoError('offline'));
  }
  if (!token) return sunoMessage(new SunoError('signed_out'));
  player.toggleStream(demo.id, { uri, headers: { Authorization: `Bearer ${token}` } });
  return null;
}
