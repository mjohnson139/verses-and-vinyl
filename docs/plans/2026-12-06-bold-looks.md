# Bold new looks: three prototypes (proposal)

Status: proposal. The owner picks one look, or a mix of parts. No app code changes until the owner picks.

Prototypes that you can use: [Verses & Vinyl: bold new looks](https://claude.ai/artifact/2ccRhRyPCoAQe75SezYDD5) (a design canvas: press Play on a phone). The source of each phone is in `prototype/looks/`. The files run only in the canvas viewer, because they use its component format (`.dc.html`).

## Why

The owner, 2026-12-06:

- "Can you whip up some out of the box look and feel for the app."
- "Make artifact prototypes."
- "Focus on inputs and animations. Make your own keyboard if you have to."
- "Success is prototypes that can be used and evaluated on user navigation and tasks in the app. Break it into task based workflows."

Before this, the owner said that the History sheet is weak, to "discard all standards and make something fun to use", and that motion must feel like a game: slow, smooth, and animated from one state to the next.

## The three looks

| | A. Night Mixtape | B. Sticker Book | C. Board Game |
|---|---|---|---|
| Feel | A dark studio at night. Neon colours. | A paper notebook. Tape, stickers, torn paper. | A chunky toy. Thick outlines, bright flat colours. |
| My Songs | Records on a shelf. A record slides out of its sleeve. "New song" is a spinning record. | Photos taped in a book. They drop in and tilt. | Game tiles. They flip over when the screen opens. |
| Letter keyboard | Dark keys that glow. A large key preview shows above your finger. | Round typewriter keys that press down. | Thick 3D keys in pastel colours that press down. |
| A typed letter | Drops in and glows, then fades to white. | Stamps in large and turns, then settles. | Falls from above and bounces. |
| Chord pad | Seven small records. A record turns when you tap it. | Seven stickers. A sticker peels up when you tap it. | Seven game tiles. A tile sinks when you tap it. |
| A chord lands | Falls from above, out of blur, with a turn. | Slaps down on the word and wobbles. | Spins down, bounces two times, and squashes. |
| History | "Rewind": a tape reel. Turn the reel with a slider; each version is a mark on the tape. | "Old pages": versions fan out like cards. Tap a card to pull it to the front. | "Song map": each version is a stop on a path. A pin hops to the stop that you tap. |

All three use the same layout and the same logic, so the comparison is about look and motion, not about features.

## Task workflows

A bar at the top of each phone gives five tasks, in order. The bar ticks a task when the songwriter finishes it, and shows "Task done". Tap the bar to see all five, or to start again.

1. Start a new song and give it a name. (My Songs, New song, type a title with the in-app keyboard, Done.)
2. Write two lines of lyrics. (In-app keyboard; the return key starts a new line.)
3. Put a chord on a word. (Switch to Chords, tap a word, tap a chord. The target moves to the next word, so a songwriter can tap chords in order.)
4. Add a chorus and move it above the verse. (Add-section buttons; move-up and move-down arrows on each section.)
5. Save a version, then bring back an older one. (History.)

## Success rubric (this exploration)

| # | Criterion | How it is checked | Tier | Pass bar | Result (2026-12-06) |
|---|---|---|---|---|---|
| R1 | Each look can be used for all five tasks, from My Songs to History. | A script in the artifact viewer does the five tasks on each phone with taps only, and reads the task bar. | A | All 3 phones show "All 5 tasks done", and the page has 0 errors. | Pass: 3 of 3, 0 errors. |
| R2 | Text and chords are put in with the prototype's own inputs, not the system keyboard. | The same script uses only the in-app letter keys, space, return and chord pad. | A | Tasks 1 to 3 pass with no system keyboard. | Pass: 3 of 3. |
| R3 | Each change of state animates, slowly and smoothly. | A reviewer reads the CSS for these 8 changes: screen change, typed letter, chord lands, keyboard to chord pad, new section, section moves, History opens and closes, task done. | B | All 8 animate, each 0.5 s to 1.4 s, and a reduced-motion rule turns them off. | Checked by the worker only. Not verified by a separate reviewer. |
| R4 | The three looks are different from each other and from today's app. | The owner compares them. | C | The owner agrees that they are three different directions. | Not yet. |
| R5 | The owner can judge each look on real tasks and pick one. | The owner does the five tasks on each phone. | C | The owner picks a look, or names the parts to mix. | Not yet. |
| R6 | Touch targets are 44 pt or more. | Read the sizes in the CSS. | A | Every button is 44 pt or more in both directions. | Fail: letter keys are 33 pt wide (system phone keyboards are about the same). Other buttons pass. |

## Risks of an in-app keyboard

An in-app keyboard gives full control of the feel and the motion. It also removes things that the system keyboard gives free. Decide these before the app gets one:

- Autocorrect, word suggestions and spell check.
- Dictation, and other languages and keyboard layouts.
- Screen reader and switch control support for each key.
- External keyboards on iPad and Android tablets.
- Narrow keys (R6).

A safer option: keep the system keyboard for letters, and use an in-app pad only for chords and section actions, where the app gains the most.

## Next step

The owner picks a look. Then the chosen look becomes an epic with its own rubric. The History redesign that is in progress uses the chosen History idea.
