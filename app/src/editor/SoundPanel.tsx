import { flowMusicText, newId, songWithBand, soundBrief, soundPrompt, SOUND_MAX } from '@verses-and-vinyl/domain';
import type { Band, Song } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { ChevronDownIcon } from '../ui/icons';
import { TextField } from '../ui/TextField';
import { color } from '../ui/theme';
import { DemoCard } from '../music/DemoCard';
import { applyDemoSound } from '../music/demoSettings';
import { useMusicEnabled } from '../music/useDemos';
import { runSongAction } from '../store/actions';
import type { OnBandAction } from '../store/actions';
import type { SongEntry } from '../store';
import { BandCard } from './BandCard';
import { copyText } from './clipboard';
import { stepKey } from './history';
import { soundStyles } from './soundStyles';
import { setTempoFromText } from './tempo';

interface Props {
  song: Song;
  /** As in SongDetails: `edit` gets the latest song, and `key` makes a run of typing one Undo step. */
  onChange: (edit: (latest: Song) => Song, key: string) => void;
  /** Opens the Key & tempo sheet, where the key is chosen. */
  onOpenKey: () => void;
  /** Every text box here is editable unless the song helper's review is on screen. */
  editable?: boolean;
  /** The saved bands, the changes to them, and every other song's row (for the Band card). */
  bands: Band[];
  onBandAction: OnBandAction;
  otherSongs: readonly Pick<SongEntry, 'bandId'>[];
  onEditBand?: (bandId: string) => void;
  onAskBand?: () => void;
}

type Copied = 'prompt' | 'brief' | 'flow' | null;
const COPIED_MS = 1600;

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

/**
 * The Sound tab (prototype `soundHTML`, without artist profiles): what the song should sound like, its tempo,
 * key and Instrumental switch, and the prompt and brief for a music tool, the same text as in Export.
 */
export function SoundPanel({ song, onChange, onOpenKey, editable = true, bands, onBandAction, otherSongs, onEditBand, onAskBand }: Props) {
  const stored = String(song.bpm ?? '');
  // The tempo as typed; it shows the stored tempo again when the field is left.
  const [draft, setDraft] = useState(stored);
  const [focused, setFocused] = useState(false);
  if (!focused && draft !== stored) setDraft(stored);
  const [copied, setCopied] = useState<Copied>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // The song with its band's players, for the prompt, brief and demo. Never saved.
  const played = songWithBand(song, bands);
  const prompt = soundPrompt(played);
  // Song demos (#183) show only with their switch on and an OpenRouter key saved.
  const demosOn = useMusicEnabled();
  const copy = async (which: Exclude<Copied, null>) => {
    const text = which === 'prompt' ? prompt : which === 'brief' ? soundBrief(played) : flowMusicText(played);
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
      <View style={soundStyles.sec}>
        <View style={soundStyles.sechd}>
          <Text style={soundStyles.stag}>Sound</Text>
        </View>
        <View style={soundStyles.card}>
          <TextInput
            testID="sound-input"
            style={styles.sound}
            value={song.sound ?? ''}
            onChangeText={(text) => onChange((latest) => runSongAction(latest, 'setSound', { sound: text }), stepKey.sound)}
            placeholder="Describe the sound: genre, mood, production…"
            placeholderTextColor={color.faint}
            accessibilityLabel="Sound description"
            multiline
            maxLength={SOUND_MAX}
            editable={editable}
            textAlignVertical="top"
          />
        </View>
      </View>

      {/* Right after the sound, so Make demo is in view with no scroll (owner, 2027-01-02). */}
      {demosOn ? (
        <DemoCard
          key={song.id}
          song={song}
          bands={bands}
          // One edit, with an Undo step of its own (a new id, so two uses never join, even after a tab switch), so one
          // Undo puts all five settings back (#210).
          onUse={editable ? (s) => onChange((latest) => applyDemoSound(latest, s, bands), `demo-settings:${newId()}`) : undefined}
        />
      ) : null}

      <BandCard song={song} bands={bands} otherSongs={otherSongs} onChange={onChange} onBandAction={onBandAction} editable={editable} onEditBand={onEditBand} onAsk={onAskBand} />

      <View style={soundStyles.sec}>
        <View style={soundStyles.sechd}>
          <Text style={soundStyles.stag}>Details</Text>
        </View>
        <View style={soundStyles.card}>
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
                style={({ pressed }) => [styles.input, styles.select, pressed && soundStyles.pressed]}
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

      <View style={soundStyles.sec}>
        <View style={soundStyles.sechd}>
          <Text style={soundStyles.stag}>Prompt</Text>
        </View>
        <View style={soundStyles.card}>
          <Text style={styles.preview} testID="sound-preview" selectable>
            {prompt}
          </Text>
          <View style={styles.buttons}>
            <Pressable
              testID="sound-copy-prompt"
              style={({ pressed }) => [styles.use, copied === 'prompt' && styles.useDone, pressed && soundStyles.pressed]}
              onPress={() => void copy('prompt')}
              accessibilityRole="button"
            >
              <Text style={[styles.useText, copied === 'prompt' && styles.useTextDone]}>{copied === 'prompt' ? 'Copied' : 'Copy prompt'}</Text>
            </Pressable>
            <Pressable
              testID="sound-copy-brief"
              style={({ pressed }) => [styles.use, styles.alt, copied === 'brief' && styles.useDone, pressed && soundStyles.pressed]}
              onPress={() => void copy('brief')}
              accessibilityRole="button"
            >
              <Text style={[styles.useText, styles.altText, copied === 'brief' && styles.useTextDone]}>{copied === 'brief' ? 'Copied' : 'Copy full brief'}</Text>
            </Pressable>
            <Pressable
              testID="sound-copy-flow"
              style={({ pressed }) => [styles.use, styles.alt, copied === 'flow' && styles.useDone, pressed && soundStyles.pressed]}
              onPress={() => void copy('flow')}
              accessibilityRole="button"
            >
              <Text style={[styles.useText, styles.altText, copied === 'flow' && styles.useTextDone]}>{copied === 'flow' ? 'Copied' : 'Copy for Flow Music'}</Text>
            </Pressable>
          </View>
          <Text style={soundStyles.hint}>Paste the prompt into the Sound box of Flow Music or another music tool. Copy for Flow Music adds the lyrics with their section labels. The brief spells out every setting for agents and other systems.</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
});
