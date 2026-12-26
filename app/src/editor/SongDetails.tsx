import { KEYS, bpmTag, keyTag } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useKeySound, useNotePlayer } from '../music/useNotePlayer';
import { runSongAction } from '../store/actions';
import { Sheet, SheetScrollView } from '../ui/Sheet';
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

  // A picked key plays its scale (#256), also when it is the key already set: a tap to hear it again.
  const player = useNotePlayer();
  const [keySound, setKeySound] = useKeySound();
  const pickKey = (next: string) => {
    onChange((s) => runSongAction(s, 'setKey', { key: next }), stepKey.songKey);
    if (keySound && next) player.scale(next);
    else player.stopScale();
  };

  const show = () => {
    setDraft(stored);
    setOpen(true);
  };
  const close = () => {
    setDraft(stored);
    setOpen(false);
  };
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
          <View style={styles.keyHead}>
            <Text style={styles.label}>Key</Text>
            <View style={styles.soundSwitch}>
              <Text style={styles.soundLabel}>Play the scale</Text>
              <Switch
                testID="key-sound"
                value={keySound}
                onValueChange={(on) => {
                  setKeySound(on);
                  if (!on) player.stopScale();
                }}
                trackColor={{ false: color.switchOff, true: color.lyricsThumb }}
                ios_backgroundColor={color.switchOff}
                thumbColor="#FFFFFF"
                // React Native Web ignores thumbColor and trackColor.true when on; it needs its own props.
                {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF', activeTrackColor: color.lyricsThumb } : {})}
                accessibilityLabel="Play the scale when I pick a key"
              />
            </View>
          </View>
          <View accessibilityRole="radiogroup" style={styles.groups}>
            <View style={styles.chips}>
              <Chip label="Not set" testID="key-option-none" checked={!song.key} onPress={() => pickKey('')} />
            </View>
            {[MAJORS, MINORS].map((group) => (
              <View key={group[0]} style={styles.chips}>
                {group.map((k) => (
                  <Chip key={k} label={k} testID={`key-option-${k}`} checked={song.key === k} onPress={() => pickKey(k)} />
                ))}
              </View>
            ))}
          </View>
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
      accessibilityState={{ checked }}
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
  sheetInner: { padding: 18, paddingBottom: 28 },
  heading: { fontSize: 22, fontWeight: '800', color: color.ink, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', color: color.muted, marginTop: 8, marginBottom: 6 },
  keyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 8 },
  soundSwitch: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  soundLabel: { fontSize: 13, fontWeight: '700', color: color.ink },
  input: { paddingHorizontal: 12 },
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
