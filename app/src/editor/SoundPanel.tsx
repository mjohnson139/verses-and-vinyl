import { INSTRUMENT_MAX, PLAYERS_MAX, flowMusicText, newId, soundBrief, soundPrompt, SOUND_MAX } from '@verses-and-vinyl/domain';
import type { Player, Song } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { ChevronDownIcon, PlusIcon, TrashIcon } from '../ui/icons';
import { TextField } from '../ui/TextField';
import { cardShadow, color, line, radius } from '../ui/theme';
import { DemoCard } from '../music/DemoCard';
import { applyDemoSound } from '../music/demoSettings';
import { useMusicEnabled } from '../music/useMusic';
import { runSongAction } from '../store/actions';
import { copyText } from './clipboard';
import { stepKey } from './history';
import { NotesCard } from './NotesCard';
import { setTempoFromText } from './tempo';

interface Props {
  song: Song;
  /** As in SongDetails: `edit` gets the latest song, and `key` makes a run of typing one Undo step. */
  onChange: (edit: (latest: Song) => Song, key: string) => void;
  /** Opens the Key & tempo sheet, where the key is chosen. */
  onOpenKey: () => void;
  /** Every text box here is editable unless the song helper's review is on screen. */
  editable?: boolean;
}

type Copied = 'prompt' | 'brief' | 'flow' | null;
const COPIED_MS = 1600;

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

/**
 * The Sound tab (prototype `soundHTML`, without artist profiles): what the song should sound like, its tempo,
 * key and Instrumental switch, and the prompt and brief for a music tool, the same text as in Export.
 */
export function SoundPanel({ song, onChange, onOpenKey, editable = true }: Props) {
  const stored = String(song.bpm ?? '');
  // The tempo as typed; it shows the stored tempo again when the field is left.
  const [draft, setDraft] = useState(stored);
  const [focused, setFocused] = useState(false);
  if (!focused && draft !== stored) setDraft(stored);
  const [copied, setCopied] = useState<Copied>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const prompt = soundPrompt(song);
  // Song demos (#183) show only with their switch on and an OpenRouter key saved.
  const demosOn = useMusicEnabled();
  // Each row edits one player's instrument; the player's name and qualities stay (the Band card, #214, edits them).
  const players = song.players ?? [];
  // Each add or remove is an Undo step of its own; typing in a row joins only the typing in that row.
  const rowStep = useRef(0);
  const rowsKey = () => `${stepKey.instrumentRows}:${++rowStep.current}`;
  const setRows = (edit: (rows: Player[]) => Player[], key: string) =>
    onChange((latest) => runSongAction(latest, 'setPlayers', { players: edit([...(latest.players ?? [])]) }), key);
  const copy = async (which: Exclude<Copied, null>) => {
    const text = which === 'prompt' ? prompt : which === 'brief' ? soundBrief(song) : flowMusicText(song);
    // No clipboard on the device yet: the share sheet has Copy (as in Export).
    if (!copyText) {
      await Share.share({ message: text }).catch(() => undefined);
      return;
    }
    try {
      await copyText(text);
      AccessibilityInfo.announceForAccessibility(which === 'prompt' ? 'Sound prompt copied' : which === 'brief' ? 'Sound brief copied' : 'Sound and lyrics copied for Flow Music');
      setCopied(which);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), COPIED_MS);
    } catch {
      // Nothing to undo; the button keeps its label.
    }
  };

  return (
    <View testID="sound-panel">
      <View style={styles.sec}>
        <View style={styles.sechd}>
          <Text style={styles.stag}>Sound</Text>
        </View>
        <View style={styles.card}>
          <TextInput
            testID="sound-input"
            style={styles.sound}
            value={song.sound ?? ''}
            onChangeText={(text) => onChange((latest) => runSongAction(latest, 'setSound', { sound: text }), stepKey.sound)}
            placeholder="Describe the sound: genre, instruments, mood, production…"
            placeholderTextColor={color.faint}
            accessibilityLabel="Sound description"
            multiline
            maxLength={SOUND_MAX}
            editable={editable}
            textAlignVertical="top"
          />
        </View>
      </View>

      <View style={styles.sec}>
        <View style={styles.sechd}>
          <Text style={styles.stag}>Instruments</Text>
        </View>
        <View style={styles.card} testID="instruments">
          {players.map(({ instrument: text }, row) => (
            <View key={row} style={styles.instRow}>
              <TextField
                testID="instrument-input"
                boxStyle={styles.instInput}
                style={styles.input}
                value={text}
                onChangeText={(next) => setRows((rows) => rows.map((x, i) => (i === row ? { ...x, instrument: next } : x)), stepKey.instrument(row))}
                placeholder={row === 0 ? 'e.g. fingerpicked nylon guitar' : 'Another instrument'}
                maxLength={INSTRUMENT_MAX}
                editable={editable}
                accessibilityLabel={`Instrument ${row + 1}`}
              />
              <Pressable
                testID="instrument-remove"
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                onPress={() => setRows((rows) => rows.filter((_, i) => i !== row), rowsKey())}
                disabled={!editable}
                accessibilityRole="button"
                accessibilityLabel={`Remove instrument ${row + 1}`}
                hitSlop={4}
              >
                <TrashIcon color={color.muted} size={18} />
              </Pressable>
            </View>
          ))}
          {players.length < PLAYERS_MAX ? (
            <Pressable
              testID="instrument-add"
              style={({ pressed }) => [styles.add, pressed && styles.pressed]}
              onPress={() => setRows((rows) => [...rows, { instrument: '' }], rowsKey())}
              disabled={!editable}
              accessibilityRole="button"
            >
              <PlusIcon color={color.ink} size={16} />
              <Text style={styles.addText}>Add instrument</Text>
            </Pressable>
          ) : null}
          <Text style={styles.hint}>Each instrument is a short prompt. The prompt below uses them, in this order.</Text>
        </View>
      </View>

      <View style={styles.sec}>
        <View style={styles.sechd}>
          <Text style={styles.stag}>Details</Text>
        </View>
        <View style={styles.card}>
          <View style={styles.dets}>
            <View style={styles.field}>
              <Text style={styles.label}>Tempo</Text>
              <TextField
                testID="sound-bpm"
                style={styles.input}
                value={draft}
                onChangeText={(text) => {
                  setDraft(text);
                  onChange((latest) => setTempoFromText(latest, text), stepKey.tempo);
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => {
                  setFocused(false);
                  setDraft(stored);
                }}
                keyboardType="number-pad"
                placeholder="bpm"
                maxLength={3}
                editable={editable}
                accessibilityLabel="Tempo"
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Key</Text>
              <Pressable
                testID="sound-key"
                style={({ pressed }) => [styles.input, styles.select, pressed && styles.pressed]}
                onPress={onOpenKey}
                disabled={!editable}
                accessibilityRole="button"
                accessibilityLabel={`Key, ${song.key || 'not set'}`}
                accessibilityHint="Opens key and tempo"
              >
                <Text style={[styles.selectText, !song.key && styles.unset]} numberOfLines={1}>
                  {song.key || 'Not set'}
                </Text>
                <ChevronDownIcon color={color.ink} size={16} />
              </Pressable>
            </View>
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Instrumental</Text>
            <Switch
              testID="sound-instrumental"
              value={!!song.instrumental}
              disabled={!editable}
              onValueChange={(on) => onChange((latest) => runSongAction(latest, 'setInstrumental', { on }), stepKey.instrumental)}
              trackColor={{ false: color.switchOff, true: color.lyricsThumb }}
              ios_backgroundColor={color.switchOff}
              thumbColor="#FFFFFF"
              // React Native Web ignores thumbColor and trackColor.true when on; it needs its own props.
              {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF', activeTrackColor: color.lyricsThumb } : {})}
              accessibilityLabel="Instrumental"
            />
          </View>
        </View>
      </View>

      <NotesCard songKey={song.key} />

      <View style={styles.sec}>
        <View style={styles.sechd}>
          <Text style={styles.stag}>Prompt</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.preview} testID="sound-preview" selectable>
            {prompt}
          </Text>
          <View style={styles.buttons}>
            <Pressable
              testID="sound-copy-prompt"
              style={({ pressed }) => [styles.use, copied === 'prompt' && styles.useDone, pressed && styles.pressed]}
              onPress={() => void copy('prompt')}
              accessibilityRole="button"
            >
              <Text style={[styles.useText, copied === 'prompt' && styles.useTextDone]}>{copied === 'prompt' ? 'Copied' : 'Copy prompt'}</Text>
            </Pressable>
            <Pressable
              testID="sound-copy-brief"
              style={({ pressed }) => [styles.use, styles.alt, copied === 'brief' && styles.useDone, pressed && styles.pressed]}
              onPress={() => void copy('brief')}
              accessibilityRole="button"
            >
              <Text style={[styles.useText, styles.altText, copied === 'brief' && styles.useTextDone]}>{copied === 'brief' ? 'Copied' : 'Copy full brief'}</Text>
            </Pressable>
            <Pressable
              testID="sound-copy-flow"
              style={({ pressed }) => [styles.use, styles.alt, copied === 'flow' && styles.useDone, pressed && styles.pressed]}
              onPress={() => void copy('flow')}
              accessibilityRole="button"
            >
              <Text style={[styles.useText, styles.altText, copied === 'flow' && styles.useTextDone]}>{copied === 'flow' ? 'Copied' : 'Copy for Flow Music'}</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>Paste the prompt into the Sound box of Flow Music or another music tool. Copy for Flow Music adds the lyrics with their section labels. The brief spells out every setting for agents and other systems.</Text>
        </View>
      </View>
      {demosOn ? (
        <DemoCard
          key={song.id}
          song={song}
          // One edit, with an Undo step of its own (a new id, so two uses never join, even after a tab switch), so one
          // Undo puts all five settings back (#210).
          onUse={editable ? (s) => onChange((latest) => applyDemoSound(latest, s), `demo-settings:${newId()}`) : undefined}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sec: { marginBottom: 24 },
  sechd: { flexDirection: 'row', gap: 8, marginBottom: 8, marginLeft: 2, minHeight: 36, alignItems: 'center' },
  // The grey-violet tag of the prototype's Sound page (`.stag.sound`).
  stag: {
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    overflow: 'hidden',
    transform: [{ rotate: '-2deg' }],
    backgroundColor: color.otherBg,
    color: color.ink,
  },
  card: {
    backgroundColor: color.card,
    borderWidth: line.width,
    borderColor: line.color,
    borderRadius: radius.card,
    padding: 14,
    ...cardShadow,
  },
  sound: { ...noOutline, minHeight: 120, padding: 0, fontSize: 17, lineHeight: 25, fontWeight: '500', color: color.ink },
  dets: { flexDirection: 'row', gap: 12 },
  field: { flex: 1, gap: 6 },
  label: { fontSize: 13, fontWeight: '700', color: color.muted },
  input: { height: 46, borderWidth: 2, borderColor: color.border, borderRadius: 14, paddingHorizontal: 12, fontSize: 16, color: color.ink, backgroundColor: color.card },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  selectText: { flex: 1, fontSize: 16, color: color.ink },
  unset: { color: color.faint },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 12 },
  switchLabel: { fontSize: 16, fontWeight: '700', color: color.ink },
  preview: { fontSize: 15, lineHeight: 22, color: color.ink, backgroundColor: color.rowHighlight, borderRadius: 12, padding: 12, marginBottom: 12, overflow: 'hidden' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  use: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  useText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  alt: { backgroundColor: color.verseBg },
  altText: { color: color.verseInk },
  useDone: { backgroundColor: color.pink },
  useTextDone: { color: '#FFFFFF' },
  pressed: { opacity: 0.7 },
  hint: { fontSize: 14, lineHeight: 20, color: color.muted },
  instRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  instInput: { flex: 1 },
  remove: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 2, borderColor: color.border, marginBottom: 10 },
  addText: { fontSize: 14, fontWeight: '800', color: color.ink },
});
