# Melody capture and the song record (#246): plan

Status: proposed (2026-12-26). The defaults stand until the owner changes them in #247. The steps are in the sub-issues of epic #246. The legal research is in [the solutions document](../solutions/spikes/song-provenance-and-copyright.md).

## Why

Owner, 2026-12-26: "capturing the lyrics, capturing the melody, actually, and capturing how we use AI in the whole creation process, since the app provides that. Yeah, we need a feature in there to kind of capture the whole provenance of a song so that we can defend the rights of what we own in the song."

US copyright protects what a person wrote. It does not protect the parts that an AI wrote. So a songwriter who uses AI needs to show which parts are their own. The app is where the work occurs, so the app can keep that record.

Two facts set the order of the work:

- **The app loses this evidence today.** Each version that it saves for the songwriter has `by: 'you'`, also when the helper wrote the words. The app keeps 60 versions and 6 chat turns. Nobody can make this evidence later, so the record comes first.
- **A demo can bring in a melody that no person wrote.** The app sends Lyria the words, sound, key and tempo, but no melody. If the songwriter hums the melody first, the record shows that a human melody came before the demo.

## Words

- **Melody:** a tune that the songwriter makes. The first form is a recording: they sing, hum or play. A later form can be notes that they tap on the screen (a separate idea, owner, 2026-12-26). It is not a demo. A demo comes from an AI service.
- **Song record:** the full list of events of one song. This is the UI name.
- **Event:** one thing that occurred, such as "you changed 4 lines" or "the helper wrote verse 2".
- **Source:** where a part came from: *you*, *helper*, *helper, then you*, *brought in*, or *not known*.

## What the record holds

| Event | When | What it keeps |
|---|---|---|
| `start` | First event of a song | Song fingerprint. For an older song: the versions, chats and demos that were found |
| `edit` | The end of a writing session, and before each other event | The lines, chords, title and sound that changed, before and after |
| `helper` | The songwriter applies helper changes (song helper, Ask, chord ideas) | The ask, provider, model, what was kept, and the number of changes skipped |
| `brought-in` | Text that arrives in one piece (a paste of any length, or dictation), a restored file, an imported take | The words or the file fingerprint, and the kind |
| `gap` | The song is not the same as the record says it is | The difference. Its source is *not known* |
| `restore` | An old version comes back | The version id and the parts |
| `melody` | A melody is recorded, brought in, renamed or deleted | Name, length, section, audio fingerprint |
| `demo` | A demo is made or imported | Provider or platform, model, sound settings, fingerprints of the song and the audio, and the melodies that existed then |
| `note` | The songwriter adds a note or the writers' names | The text. It always shows as "Added by you" |

```ts
interface RecordEvent {
  id: ID;
  songId: ID;
  at: number;       // the device clock
  kind: 'start' | 'edit' | 'helper' | 'brought-in' | 'restore' | 'melody' | 'demo' | 'note';
  data: …;          // one shape for each kind, decided in #248
  prev: string[];   // fingerprints of the newest events that this device knew
  hash: string;     // SHA-256 of all the fields above
  schemaVersion: number;
}
```

## Rules

- **Never credit the songwriter by default.** The source is *you* only when the app saw the songwriter type it. If the app does not know, it says *not known*. An error must never turn AI words into human words.
- **Order:** the app writes the open edits first, then the helper event. If not, the two mix.
- **Find gaps.** When a song opens, and before each event, the app compares the song with the last state in the record. It writes a difference that it did not see as a `gap` event. So a crash, a restore or a missed write point gives "not known", never "you".
- **Close is more than the Back button.** The app also writes the open edits when it goes to the background, when the editor closes in any way, and when a tablet changes to another song.
- **Parts of a line keep their source.** Split, join, move, copy, Make Unique and a partial paste make new line ids. If new text is a piece of text that the record knows, it gets the source of that text.
- **One piece of text is not typing.** Text of more than a few characters that arrives in one change is *brought in*, unless it matches known text. The app cannot tell a paste from dictation, so the screen says "Pasted or dictated". The songwriter can add a note.
- **Undo, Redo and restore** give a line the source it had when it last had that text.
- **One file for each event:** `record/<song id>/<event id>.json`, through the store queue and `writeSafe`. Two devices then join their records with no conflict. `prev` can hold more than one fingerprint after a join.
- **The song comes first.** If a record write fails, the song still saves.
- **No work for each key press.** An `edit` event compares two songs at the end of a session.
- **Deleted songs** keep their record, as they keep their versions.
- **Deletes stay deleted.** "Delete record" and the delete of a melody leave a small marker, so that an old backup does not bring them back.
- **An ask about the full library** can name other songs. If an Ask changes more than one song, the record of each song says that Ask was used, but it does not keep the text of the ask.
- **The backup** has the record and the melodies. It does not have demo audio (2026-12-14) or API keys.
- **Melody format:** each melody file has `form: 'recording' | 'notes'`. This epic writes only `recording`, which points to an audio file. A `notes` melody will hold a list of notes (pitch, start, length) and no audio. An app that does not know a form keeps the file and does not delete it.
- **Melody audio:** `melodies/<song id>/`. AAC, one channel, 64 kbit/s: about 0.5 MB for each minute.
- **Nothing leaves the device** unless the songwriter shares it or backs it up.

## What the record can and cannot show

| It can show | It cannot show |
|---|---|
| Which words the app's helper wrote, and which words were typed | Where typed words came from before. A person can type words from another AI app |
| The order: melody, words, demo | The true date. The times come from the device clock, which a person can change |
| That a file did not change after the app made its fingerprint | That nobody made the full record again. The songwriter controls the device |
| A clear list for a copyright form | Ownership. Registration and a court decide that |

An outside time-stamp service would make the dates stronger, but it is a new host. The default is to leave it out. A copyright registration gives a date from the government and more legal value, so the report points the songwriter there.

## What the app must not say

The copy must not promise legal protection. A test fails if these words are in the UI copy or the report: "proof of ownership", "proves you own", "legal proof", "legally protected", "protects your copyright", "guarantee", "court-ready", "certified", "tamper-proof".

Use: "a record of how you made this song", "the app recorded", "you added". The report always shows its limits and says "This is not legal advice."

## Build notes

- `expo-audio` ~58.0.12 is installed and records on iOS and Android. The microphone permission is off today, so #252 is a native change. It adds no package and no iOS capability.
- `expo-audio` records to the cache, which the system can empty. Move the file at once. An M4A file can be unplayable if the app stops before the recorder closes it. #252 starts with a test of this on a device.
- "Back up my songs" does not have the saved versions today. #254 puts them in the evidence file.
- #250 changes `EditorScreen.tsx`, which the bands work changes too. Start it from the latest `main`.

## Not in this epic

- Notes or sheet music from a recording.
- A melody sent to an AI music service, so that the demo follows it. This is a good next step: the Copyright Office says that a person's own work can stay protected when it can be seen in the AI output. It needs a provider that accepts audio and an owner decision.
- Splits and agreements between writers.
- A connection to the Copyright Office, ASCAP or BMI.
