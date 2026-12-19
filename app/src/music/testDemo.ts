import { keyChords, NOTES } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';

/**
 * The free test demo (#229, epic #168 R12). The app makes a short tune on the device from the song's chords and
 * tempo: a soft bass note and a picked chord for each bar, as a 16-bit mono WAV. It sends nothing and costs nothing,
 * so the songwriter can test the whole demo flow (confirm, making, save, play, the Demos library) for free.
 */
export const TEST_MODEL = 'test/sample';

const RATE = 22050;
/** The tune stops near this length, at the end of a bar. */
const TARGET_SECONDS = 20;
const FALLBACK = ['C', 'G', 'Am', 'F'];

const FLATS: Record<string, string> = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb', Cb: 'B', 'E#': 'F', Fb: 'E', 'B#': 'C' };

/**
 * A chord symbol to its pitch class (0 = C) and whether it is minor. Null if the symbol does not start with a note.
 * Other qualities (dim, aug, sus) play as major: this is a test tune, not a real arrangement.
 */
export function parseChord(symbol: string): { root: number; minor: boolean } | null {
  const m = /^([A-G])([#b]?)(.*)$/.exec(symbol.trim());
  if (!m) return null;
  const name = m[1]! + m[2]!;
  const root = NOTES.indexOf(FLATS[name] ?? name);
  if (root < 0) return null;
  const rest = m[3]!.split('/')[0]!;
  const minor = (/^m(?!aj)/.test(rest) || rest.startsWith('min')) && !rest.startsWith('maj');
  return { root, minor };
}

/** The chords in play order. With no chords, four chords of the key; with no key, C G Am F. */
export function chordsInOrder(song: Song): { root: number; minor: boolean }[] {
  const out: { root: number; minor: boolean }[] = [];
  for (const occ of song.arrangement) {
    for (const line of song.sections[occ.sectionId]?.lines ?? []) {
      for (const c of [...line.chords].sort((a, b) => a.offset - b.offset)) {
        const p = parseChord(c.symbol);
        if (p) out.push(p);
      }
    }
  }
  if (out.length) return out;
  // I V vi IV in major, i VI III VII in minor (keyChords' order); a key it cannot read gives C G Am F.
  const all = keyChords(song.key);
  const picked = all[0]?.endsWith('m') ? [0, 5, 2, 6].map((i) => all[i]!) : all === keyChords(undefined) ? FALLBACK : [0, 4, 5, 3].map((i) => all[i]!);
  return picked.map((s) => parseChord(s) ?? { root: 0, minor: false });
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Song to WAV bytes. Pure and deterministic: the same song gives the same bytes. */
export function makeTestDemo(song: Song): Uint8Array {
  const bpm = Math.min(160, Math.max(60, song.bpm || 90));
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = Math.max(2, Math.round(TARGET_SECONDS / bar));
  const chords = chordsInOrder(song);
  const length = Math.ceil((bars * bar + 1.5) * RATE);
  const mix = new Float32Array(length);

  const note = (freq: number, start: number, dur: number, gain: number, decay: number) => {
    const s0 = Math.floor(start * RATE);
    // Stop where the decay is below 1%: less work on the JS thread (Hermes has no JIT).
    const n = Math.min(length - s0, Math.floor(Math.min(dur, 4.6 / decay) * RATE));
    const w = (2 * Math.PI * freq) / RATE;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      const env = Math.min(1, t / 0.005) * Math.exp(-t * decay);
      mix[s0 + i]! += gain * env * (Math.sin(w * i) + 0.3 * Math.sin(2 * w * i) + 0.1 * Math.sin(3 * w * i));
    }
  };

  for (let b = 0; b < bars; b++) {
    const { root, minor } = chords[b % chords.length]!;
    const t0 = b * bar;
    const base = 48 + root; // C3 and up
    note(hz(base - 12), t0, bar, 0.28, 1.6);
    const triad = [base + 12, base + 12 + (minor ? 3 : 4), base + 19, base + 24];
    // Eighth notes up and down the chord.
    const pattern = [0, 1, 2, 3, 2, 1, 2, 1];
    pattern.forEach((k, i) => note(hz(triad[k]!), t0 + (i * beat) / 2, beat * 2, 0.12, 3.5));
  }

  // Fade out the last second.
  const fade = RATE;
  for (let i = 0; i < fade; i++) mix[length - 1 - i]! *= i / fade;

  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(mix[i]!));
  const scale = peak > 0 ? 0.8 / peak : 0;

  const out = new Uint8Array(44 + length * 2);
  const v = new DataView(out.buffer);
  const ascii = (at: number, s: string) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + length * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) v.setInt16(44 + i * 2, Math.round(mix[i]! * scale * 32767), true);
  return out;
}

/** Seconds of audio in a WAV that `makeTestDemo` made. */
export const wavSeconds = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(40, true) / 2 / RATE;
