import type { TextStyle } from 'react-native';

/**
 * The lyric line's type, shared by the editable field (`LineField`) and the
 * `Text` that `ChordLine` draws over it to find where each letter is. They
 * must wrap identically, so every property that changes how text is laid out
 * lives here and nowhere else (#33).
 */
export const LYRIC_PAD_TOP = 4;
export const LYRIC_MIN_HEIGHT = 64;
export const LYRIC_LINE_HEIGHT = 60;

/** What changes a letter's width: used for the hidden measuring rows too. */
export const lyricFont: TextStyle = { fontSize: 17, fontWeight: '500', letterSpacing: 0 };

/** The 60px line height leaves room for chords above the words. */
export const lyricText: TextStyle = { ...lyricFont, lineHeight: LYRIC_LINE_HEIGHT, paddingTop: LYRIC_PAD_TOP, paddingHorizontal: 0, paddingBottom: 0 };

/** Android: the field and the `Text` must break lines the same way (both default to this; say it so neither drifts). */
export const LYRIC_BREAK_STRATEGY = 'highQuality' as const;
