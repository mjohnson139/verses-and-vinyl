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

/**
 * iOS: React Native puts a `Text`'s letters in the middle of their line height (`RCTApplyBaselineOffset`), but does not do
 * this for a `TextInput`, whose letters sit at the bottom. So the field's words were this much under the `Text` that the
 * chords are measured from: a gap under each chord, and the words jumped on a mode switch (owner, 2027-01-01). The
 * field moves up by it. 1.193 is the line height of San Francisco over its size.
 */
export const LYRIC_TEXT_RISE = (LYRIC_LINE_HEIGHT - 17 * 1.193) / 2;
