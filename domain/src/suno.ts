/**
 * What the app sends to Suno to make a song (epic #168, #242). Suno's custom mode takes the lyrics and the style
 * apart: the lyrics are sung as written, and the style is a list of tags. Pure: nothing leaves the device here.
 */
import { SUNO_LYRICS_MAX, SUNO_STYLE_MAX, sunoLyrics, toLyrics } from './export';
import { cutText } from './song';
import { soundingKey } from './chart';
import { sunoStyleFull } from './sound';
import type { Song } from './types';

/** Suno's own limit (its `audio-create` tool, read 2027-01-01). The other two are in `export.ts`. */
export const SUNO_TITLE_MAX = 256;

export interface SunoRequest {
  title?: string;
  style: string;
  /** Left out for an instrumental song, or a song with no words. */
  lyrics?: string;
  instrumental: boolean;
}

export interface SunoRequestCheck {
  request: SunoRequest;
  /** True when the style was longer than Suno allows and its end was cut. */
  styleCut: boolean;
  /** True when the lyrics are longer than Suno allows. They are never cut, so this song cannot be sent. */
  lyricsTooLong: boolean;
}

/** For a song with a band, pass `songWithBand(song, bands)`. */
export function sunoRequest(song: Song): SunoRequestCheck {
  const full = sunoStyleFull(song);
  const styleCut = full.length > SUNO_STYLE_MAX;
  let style = full;
  if (styleCut) {
    // The key and the tempo come last in the prompt. Keep them, and cut the words before them.
    const end = [song.instrumental ? 'instrumental, no vocals' : '', song.key ? soundingKey(song) : '', song.bpm ? `${song.bpm} BPM` : ''].filter(Boolean).join(', ');
    const room = SUNO_STYLE_MAX - (end ? end.length + 2 : 0);
    const head = cutText(full, room).replace(/,[^,]*$/, '');
    style = end ? `${head}, ${end}` : head;
  }
  // Section tags alone are not lyrics: with no words, Suno would make up its own.
  const lyrics = song.instrumental || !toLyrics(song) ? '' : sunoLyrics(song);
  const title = cutText(song.title.trim(), SUNO_TITLE_MAX);
  const request: SunoRequest = { style, instrumental: !lyrics };
  if (title) request.title = title;
  if (lyrics) request.lyrics = lyrics;
  return { request, styleCut, lyricsTooLong: lyrics.length > SUNO_LYRICS_MAX };
}
