/**
 * The Sound prompt and the Sound brief for a music tool such as Google Flow
 * Music (owner, 2026-12-06: "I want a sound prompt as well"). Ported from
 * prototype/index.html `soundPrompt` and `soundBrief`, without artist
 * profiles (parked). The songwriter types the sound on the Sound tab (owner,
 * 2026-12-12). When there is none, the prompt is made from the song itself by
 * fixed rules: the tempo, the key's mode, the chords, the sections and how many
 * words a line has. No AI, nothing leaves the device.
 */
import { soundingKey } from './chart';
import { parseKey } from './details';
import { SUNO_STYLE_MAX, sunoLyrics, toLyrics } from './export';
import { playerPrompt } from './bands';
import { cutText, displayTitle } from './song';
import type { Song } from './types';

/** The most a sound can hold: what Suno's style box takes (owner, 2027-01-01). The prototype had 600. */
export const SOUND_MAX = 1000;

/**
 * The Sound box, typed into (prototype `setSongField('sound', …)`). Keeps the
 * songwriter's spaces while they type; only the length is cut. Same object when
 * nothing changes. Never stamps updatedAt (the caller does).
 */
export function setSound<S extends Pick<Song, 'sound'>>(song: S, text: string): S {
  const next = cutText(text, SOUND_MAX);
  return (song.sound ?? '') === next ? song : { ...song, sound: next };
}

/**
 * The prompt text of each player with an instrument, in the songwriter's order: "instrument" or
 * "instrument (qualities)". Never a player's name. For a song with a band, pass `songWithBand(song, bands)`.
 * For an old song, whose players have only an instrument, this is the old instrument list.
 */
export function instrumentsUsed(song: Pick<Song, 'players'>): string[] {
  return (song.players ?? []).map(playerPrompt).filter(Boolean);
}

/** The Instrumental switch. Same object when nothing changes. */
export function setInstrumental<S extends Pick<Song, 'instrumental'>>(song: S, on: boolean): S {
  return !!song.instrumental === on ? song : { ...song, instrumental: on };
}

const clip = (s: string | undefined) => (s ?? '').trim().replace(/\s+/g, ' ').slice(0, SOUND_MAX);

/** The sections in play order, with their kinds and lines. */
function played(song: Song) {
  return song.arrangement.map((o) => song.sections[o.sectionId]).filter((s) => s !== undefined);
}

/** Each chord symbol once, in the order it is first played. */
export function chordsUsed(song: Song): string[] {
  const used: string[] = [];
  for (const s of played(song)) {
    for (const l of s.lines) {
      for (const c of l.chords.slice().sort((a, b) => a.offset - b.offset)) {
        if (!used.includes(c.symbol)) used.push(c.symbol);
      }
    }
  }
  return used;
}

/** Tempo to feel and a band that suits it. Unset tempo reads as mid-tempo. */
function tempoFeel(bpm: number | null | undefined, minor: boolean): { feel: string; band: string } {
  const b = bpm ?? 100;
  if (b < 72) return { feel: 'slow, spacious ballad', band: minor ? 'soft piano, airy pads and cello' : 'gentle piano, soft strings and brushed drums' };
  if (b < 92) return { feel: 'laid-back groove', band: minor ? 'moody electric piano, round bass and soft drums' : 'warm acoustic guitar, round bass and relaxed drums' };
  if (b < 112) return { feel: 'mid-tempo groove', band: minor ? 'clean electric guitar, deep bass and tight drums' : 'strummed acoustic guitar, warm bass and steady drums' };
  if (b < 132) return { feel: 'upbeat, driving rhythm', band: minor ? 'gritty electric guitars, driving bass and punchy drums' : 'bright electric guitars, driving bassline and stomping kick drum' };
  if (b < 152) return { feel: 'high-energy and fast', band: minor ? 'distorted guitars, pounding drums and pulsing bass' : 'jangly guitars, fast drums and bouncing bass' };
  return { feel: 'frantic, high-octane', band: 'fast distorted guitars and blasting drums' };
}

/** The colour of the harmony, from the chord symbols. '' when there are no chords. */
function harmony(chords: string[]): string {
  if (!chords.length) return '';
  const has = (re: RegExp) => chords.some((c) => re.test(c));
  if (has(/(maj7|m7|7|9|11|13)/)) return 'jazzy, soulful chord colours';
  if (has(/sus|add/)) return 'open, ringing chords';
  if (has(/^[A-G][#b]?5$/)) return 'crunchy power chords';
  const minors = chords.filter((c) => /^[A-G][#b]?m(?!aj)/.test(c)).length;
  if (minors * 2 > chords.length) return 'melancholy minor harmony';
  return 'simple singalong chords';
}

/** The shape of the song, from its sections. '' when it is one section. */
function structure(song: Song): string {
  const kinds = played(song).map((s) => s.kind);
  const choruses = kinds.filter((k) => k === 'chorus').length;
  const parts: string[] = [];
  if (choruses >= 2 && kinds.includes('verse')) parts.push('verses that build into a big anthemic chorus');
  else if (choruses >= 1) parts.push('a catchy chorus');
  if (kinds.includes('bridge')) parts.push('a lift in the bridge');
  if (kinds.includes('intro')) parts.push('a short intro');
  return parts.join(', ');
}

/** How the lyrics are sung, from the number of words a line has. */
function delivery(song: Song): string {
  const lines = played(song).flatMap((s) => s.lines.map((l) => l.text.trim()).filter(Boolean));
  if (!lines.length) return 'expressive lead vocals';
  const words = lines.reduce((n, l) => n + l.split(/\s+/).length, 0) / lines.length;
  if (words >= 10) return 'rhythmic, wordy lead vocals';
  if (words <= 4) return 'sparse, breathy lead vocals';
  return 'expressive, heartfelt lead vocals';
}

/**
 * One line for the Sound box of a music tool: what the songwriter typed, or a
 * description made from the song, then the vocals, the key and the tempo.
 */
export function soundPrompt(song: Song): string {
  const key = parseKey(song.key);
  const minor = key?.mode === 'minor';
  const parts: string[] = [];
  const typed = clip(song.sound);
  // The songwriter's players take the place of the band the rules would pick.
  const instruments = instrumentsUsed(song);
  if (typed) {
    parts.push(typed, ...instruments);
  } else {
    const { feel, band } = tempoFeel(song.bpm, minor);
    const players = instruments.length ? instruments : [band];
    parts.push(feel, key ? (minor ? 'moody and bittersweet' : 'warm and uplifting') : '', ...players, harmony(chordsUsed(song)), structure(song));
  }
  parts.push(song.instrumental ? 'instrumental, no vocals' : typed ? '' : delivery(song));
  // What a music tool makes is what the listener hears, so the key includes the capo.
  if (song.key) parts.push(`key of ${soundingKey(song)}`);
  if (song.bpm) parts.push(`${song.bpm} bpm`);
  return parts.filter(Boolean).join(', ');
}

/** Every sound setting on its own line, for agents and other tools (prototype `soundBrief`). */
export function soundBrief(song: Song): string {
  const lines = [`Song: ${song.title.trim() || 'Untitled song'}`];
  const typed = clip(song.sound);
  if (typed) lines.push(`Sound: ${typed}`);
  const instruments = instrumentsUsed(song);
  if (instruments.length) lines.push(`Band: ${instruments.join('; ')}`);
  lines.push(`Vocals: ${song.instrumental ? 'instrumental, no vocals' : 'sung lyrics'}`);
  if (song.bpm) lines.push(`Tempo: ${song.bpm} bpm`);
  if (song.key) lines.push(`Key: ${soundingKey(song)}`);
  if (song.meter) lines.push(`Meter: ${song.meter}`);
  const names = played(song).map((s) => s.name);
  if (names.length) lines.push(`Structure: ${names.join(' → ')}`);
  const chords = chordsUsed(song);
  if (chords.length) lines.push(`Chords: ${chords.join(' ')}${song.capo ? ` (shapes, capo ${song.capo})` : ''}`);
  lines.push('', `Prompt: ${soundPrompt(song)}`);
  return lines.join('\n');
}

/**
 * The text for Suno's Styles box. What the songwriter typed goes as typed, then each player, the key, the tempo and
 * "instrumental" when the text does not say them already, so a style that came from Suno goes back the same. With
 * nothing typed it is the prompt made from the song. Cut at a comma to what the box takes.
 */
export function sunoStyle(song: Song): string {
  return fitStyle(sunoStyleFull(song));
}

/** The same text before the cut, to know if Suno's limit takes something away. */
export function sunoStyleFull(song: Song): string {
  const typed = (song.sound ?? '').trim();
  if (!typed) return soundPrompt(song);
  const has = (s: string) => typed.toLowerCase().includes(s.toLowerCase());
  const parts = [typed, ...instrumentsUsed(song).filter((p) => !has(p))];
  if (song.instrumental && !/\binstrumental\b|no vocals/i.test(typed)) parts.push('instrumental, no vocals');
  if (song.key && !/\b[A-G][#b♯♭]?\s*(major|minor|maj|min)\b|same key/i.test(typed)) parts.push(soundingKey(song));
  if (song.bpm && !/\d\s*bpm\b/i.test(typed)) parts.push(`${song.bpm} BPM`);
  return parts.map((p) => p.replace(/[\s,.;]+$/, (end) => (parts.length > 1 ? '' : end.trimEnd()))).join(', ');
}

function fitStyle(text: string): string {
  if (text.length <= SUNO_STYLE_MAX) return text;
  const cut = cutText(text, SUNO_STYLE_MAX);
  const comma = cut.lastIndexOf(',');
  return (comma > SUNO_STYLE_MAX / 2 ? cut.slice(0, comma) : cut).trimEnd();
}

/** The song for Suno's custom mode: one text for each box. Suno has no box for chords, so they stay in the app. */
export function sunoText(song: Song): { title: string; style: string; lyrics: string } {
  return { title: displayTitle(song), style: sunoStyle(song), lyrics: sunoLyrics(song) };
}

/** All three as one text, to share. `readSongText` reads it back. */
export function sunoShareText(song: Song): string {
  const t = sunoText(song);
  return [`Title: ${t.title}`, '', 'Style:', t.style.replace(/\n\s*\n/g, '\n'), '', 'Lyrics:', t.lyrics].join('\n').trim();
}

/**
 * One text for Flow Music (or another music tool): the sound prompt, then the lyrics with
 * `[Section]` labels, as `toLyrics` makes them for Flow Music's Compose screen. An instrumental
 * song, or a song with no words, gives the prompt only. No AI, nothing leaves the device.
 */
export function flowMusicText(song: Song): string {
  const sound = `Sound: ${soundPrompt(song)}`;
  const lyrics = song.instrumental ? '' : toLyrics(song);
  return lyrics ? `${sound}\n\nLyrics:\n${lyrics}` : sound;
}

/**
 * The prompt for a full-song demo from a music model such as Google Lyria (epic #168, #183). Lyria takes style,
 * tempo, key and structure as plain text, and sings lyrics given with `[Section]` labels. The songwriter's words
 * go in as written, in play order. An instrumental song, or a song with no words, asks for no vocals.
 */
export function demoPrompt(song: Song): string {
  const lyrics = song.instrumental ? '' : toLyrics(song);
  const names = played(song).map((s) => s.name);
  const lines = [
    `Make a full song demo${song.title.trim() ? ` called "${song.title.trim()}"` : ''}.`,
    `Style: ${soundPrompt(song)}.`,
  ];
  const instruments = instrumentsUsed(song);
  if (instruments.length) lines.push(`Instruments: ${instruments.join('; ')}.`);
  if (song.bpm) lines.push(`Tempo: ${song.bpm} BPM.`);
  if (song.key) lines.push(`Key: ${soundingKey(song)}.`);
  if (names.length) lines.push(`Structure: ${names.join(', ')}.`);
  if (lyrics) lines.push('Sing these lyrics exactly as written, in this order. Do not add or change words.', '', lyrics);
  else lines.push('Instrumental only, no vocals.');
  return lines.join('\n');
}
