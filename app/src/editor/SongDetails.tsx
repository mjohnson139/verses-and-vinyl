import { CAPO_MAX, CREDIT_MAX, KEYS, PLAY_NOTE_MAX, bpmTag, keyTag, soundingKey } from '@verses-and-vinyl/domain';
import type { Song, SongInfo } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { runSongAction } from '../store/actions';
import { Sheet, SheetGrab, SheetScrollView } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { color } from '../ui/theme';
import { stepKey } from './history';
import { setTempoFromText } from './tempo';

interface Props {
  song: Song;
  /**
   * `edit` gets the latest song, so two quick edits never use a stale copy.
   * `key` makes a run of tempo keys, or of key changes, one Undo step (editor/history).
   */
  onChange: (edit: (latest: Song) => Song, key: string) => void;
  /** The sheet is open. The editor holds this, so the Sound tab's Key field can open it too. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// Slim pills, with the touch area grown to 44pt.
const HIT = { top: 10, bottom: 10, left: 4, right: 4 };
const CAPOS = Array.from({ length: CAPO_MAX }, (_, i) => i + 1);
const METERS = ['4/4', '3/4', '6/8', '2/4', '12/8'];
const CREDITS = [
  { field: 'writer', label: 'Written by', max: CREDIT_MAX },
  { field: 'copyright', label: 'Copyright', max: CREDIT_MAX },
  { field: 'playNote', label: 'Playing note', max: PLAY_NOTE_MAX },
] as const;
const MAJORS = KEYS.filter((k) => k.endsWith('major'));
const MINORS = KEYS.filter((k) => k.endsWith('minor'));

/** The key, tempo and parts pills under the title (prototype `.meta`), and the sheet that sets key and tempo. */
export function SongDetails({ song, onChange, open, onOpenChange: setOpen }: Props) {
  const stored = String(song.bpm ?? '');
  const [draft, setDraft] = useState(stored);
  // Opened from the Sound tab: the field starts from the stored tempo.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setDraft(stored);
  }
  const key = keyTag(song);
  const bpm = bpmTag(song);
  const parts = song.arrangement.length;

  const show = () => {
    setDraft(stored);
    setOpen(true);
  };
  const close = () => {
    setDraft(stored);
    setOpen(false);
  };
  const setInfo = (field: keyof SongInfo, value: string | number | null) => onChange((s) => runSongAction(s, 'setSongInfo', { [field]: value }), stepKey.songInfo(field));
  const meters = song.meter && !METERS.includes(song.meter) ? [...METERS, song.meter] : METERS;
  const tag = (text: string, testID: string) => (
    <Pressable
      testID={testID}
      style={styles.tag}
      hitSlop={HIT}
      onPress={show}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint="Opens key and tempo"
    >
      <Text style={styles.tagText}>{text}</Text>
    </Pressable>
  );

  return (
    <>
      <View style={styles.tags}>
        {key ? tag(key, 'key-tag') : null}
        {bpm ? tag(bpm, 'bpm-tag') : null}
        {song.capo ? tag(`Capo ${song.capo}`, 'capo-tag') : null}
        {!key && !bpm ? (
          <Pressable
            testID="details-open"
            style={[styles.tag, styles.quiet]}
            hitSlop={HIT}
            onPress={show}
            accessibilityRole="button"
            accessibilityLabel="Key and tempo"
          >
            <Text style={[styles.tagText, styles.quietText]}>Key & tempo</Text>
          </Pressable>
        ) : null}
        {parts ? (
          <View style={styles.tag} testID="parts-tag">
            <Text style={styles.tagText}>{parts === 1 ? '1 part' : `${parts} parts`}</Text>
          </View>
        ) : null}
      </View>
      <Sheet visible={open} onClose={close} avoidKeyboard closeLabel="Close details" scrimTestID="details-backdrop" style={styles.sheet}>
        <SheetGrab />
        {/* Scrolls when a short phone, landscape or the keyboard leaves too little room. */}
        <SheetScrollView contentContainerStyle={styles.sheetInner} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" testID="details-sheet">
          <Text style={styles.heading} accessibilityRole="header">
            Details
          </Text>
          <Text style={styles.label}>Tempo</Text>
          <TextField
            testID="bpm-input"
            style={styles.input}
            value={draft}
            onChangeText={(text) => {
              setDraft(text);
              onChange((latest) => setTempoFromText(latest, text), stepKey.tempo);
            }}
            onBlur={() => setDraft(stored)}
            keyboardType="number-pad"
            placeholder="bpm"
            maxLength={3}
            accessibilityLabel="Tempo"
          />
          <Text style={styles.label}>Key</Text>
          <View accessibilityRole="radiogroup" style={styles.groups}>
            <View style={styles.chips}>
              <Chip label="Not set" testID="key-option-none" checked={!song.key} onPress={() => onChange((s) => runSongAction(s, 'setKey', { key: '' }), stepKey.songKey)} />
            </View>
            {[MAJORS, MINORS].map((group) => (
              <View key={group[0]} style={styles.chips}>
                {group.map((k) => (
                  <Chip key={k} label={k} testID={`key-option-${k}`} checked={song.key === k} onPress={() => onChange((s) => runSongAction(s, 'setKey', { key: k }), stepKey.songKey)} />
                ))}
              </View>
            ))}
          </View>
          <Text style={styles.label}>Capo</Text>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            <Chip label="None" testID="capo-option-none" checked={!song.capo} onPress={() => setInfo('capo', null)} />
            {CAPOS.map((n) => (
              <Chip key={n} label={String(n)} testID={`capo-option-${n}`} checked={song.capo === n} onPress={() => setInfo('capo', n)} />
            ))}
          </View>
          {song.capo ? (
            <Text style={styles.note} testID="capo-note">
              {song.key ? `You play ${song.key} shapes. The song sounds in ${soundingKey(song)}.` : 'Write the chords as the shapes you play.'}
            </Text>
          ) : null}
          <Text style={styles.label}>Time signature</Text>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            <Chip label="Not set" testID="meter-option-none" checked={!song.meter} onPress={() => setInfo('meter', null)} />
            {meters.map((m) => (
              <Chip key={m} label={m} testID={`meter-option-${m}`} checked={song.meter === m} onPress={() => setInfo('meter', m)} />
            ))}
          </View>
          {CREDITS.map(({ field, label, max }) => (
            <View key={field}>
              <Text style={styles.label}>{label}</Text>
              <TextField testID={`info-${field}`} style={styles.input} value={song[field] ?? ''} onChangeText={(text) => setInfo(field, text)} maxLength={max} accessibilityLabel={label} />
            </View>
          ))}
          <Pressable testID="details-done" style={styles.done} onPress={close} accessibilityRole="button">
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </SheetScrollView>
      </Sheet>
    </>
  );
}

function Chip({ label, testID, checked, onPress }: { label: string; testID: string; checked: boolean; onPress: () => void }) {
  return (
    <Pressable
      testID={testID}
      style={[styles.chip, checked && styles.chipOn]}
      onPress={onPress}
      accessibilityRole="radio"
      aria-checked={checked}
      accessibilityLabel={label}
    >
      <Text style={[styles.chipText, checked && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}


const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tag: { minHeight: 26, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 999, backgroundColor: color.tagBg },
  tagText: { fontSize: 12, fontWeight: '700', color: color.tagInk },
  quiet: { backgroundColor: 'transparent', borderWidth: 2, borderColor: color.border, borderStyle: 'dashed', paddingHorizontal: 10 },
  quietText: { color: color.muted },
  sheet: {
    backgroundColor: color.page,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: color.border,
  },
  sheetInner: { padding: 18, paddingTop: 4, paddingBottom: 28 },
  heading: { fontSize: 22, fontWeight: '800', color: color.ink, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', color: color.muted, marginTop: 8, marginBottom: 6 },
  input: { paddingHorizontal: 12 },
  note: { marginTop: 8, fontSize: 13, lineHeight: 18, color: color.muted },
  groups: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
  },
  chipOn: { backgroundColor: color.pink, borderColor: color.pink },
  chipText: { fontSize: 14, fontWeight: '700', color: color.ink },
  chipTextOn: { color: '#FFFFFF' },
  done: { minHeight: 48, marginTop: 18, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: color.pink },
  doneText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
});
