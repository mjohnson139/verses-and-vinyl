---
title: AI music demos, stems and mixes from a song (research, December 2026)
module: app, domain
date: 2026-12-14
problem_type: spike
component: music helper, sound, audio
severity: medium
tags: [ai-music, lyria, gemini-api, elevenlabs-music, stems, stem-separation, mixer, react-native-audio-api, expo-audio, byok, hosts, privacy]
---

## Question

Can Verses & Vinyl make a demo of a song with an AI music service? Can it give one track for each instrument (stems)? Can the songwriter mix those tracks in the app? Can the feature work like the song helper: optional, off by default, with the songwriter's own key and a choice of provider?

Owner, 2026-12-14: "I want to investigate if we could use ai music generation services to create the tracks for a song. Investigate services that would allow me to create a demo or individual tracks for each instruments. The stems. But also have the ability to do mixes as well. This is a big departure and I agree we need to think it through carefully. Song writing is the focus but. I find myself trying the ideas in my Google flow music. I want to make this a feature. Configurable like the ai feature." Owner, 2026-12-14: "Instruments are just prompts."

**Short answer:** yes, in phases. Two services have a public API that a phone can call with the songwriter's own key: Google Lyria 3.5 (Gemini API) and ElevenLabs Music. Neither service makes separate instrument tracks that stay in time with each other from separate prompts. The reliable way to get stems today is: make one full demo, then split it into stems (ElevenLabs stem separation). The mixer runs on the device. This feature adds new hosts and a second kind of AI, so the owner must decide it first (see "Decisions for the owner").

This is research only. Nothing is built. Web sources change fast in this field. Check each price and limit again before the work starts.

## What the app has today

- **The Sound tab** (`domain/src/sound.ts`): the sound text, the Instrumental switch, the key and the tempo. `soundPrompt` and `soundBrief` make a prompt by fixed rules. The export makes lyrics with `[Section]` tags that paste into Flow Music's Compose screen. Today the owner copies this into Flow Music by hand.
- **The song helper** (epic #59) and **the app helper** (epic #137): optional AI, off by default and invisible when off, the songwriter's own key in the device keychain, one gate (`useHelperEnabled()`), a settings file with a provider name. A second text provider (OpenRouter) is in progress (#163, #164).
- **Hard lines** (`.github/dev-process.md`): the app sends data only to the songwriter's iCloud Drive and Google Drive, and to `api.anthropic.com` when the helper is on. A music service is a new host. It needs an owner decision and a change to `PRIVACY.md`.

## The services (December 2026)

| Service | Public API for an app | Vocals and our lyrics | Song inputs | Stems | Price (API) | Use for us |
|---|---|---|---|---|---|---|
| **Google Lyria 3.5** (Gemini API, model `lyria-3.5`) | Yes, since 2026-09-04. API key from Google AI Studio. Paid tier only; no free tier. | Yes. Our lyrics go in the prompt with `[Verse]`, `[Chorus]` tags. | Text prompt: instruments, BPM, key, mood, structure, timestamped blocks. Image input. No separate BPM or key field. | No | About $0.08 for each song (up to about 3 minutes). Lyria 3 Clip: $0.04 for 30 seconds. | Demo. The same model family as Flow Music, which the owner uses. |
| **Lyria RealTime** (Gemini API) | Yes, WebSocket stream | No (instrumental) | Weighted text prompts that change live, BPM, density, scale | No | Check | A live jam or a backing loop. Not a demo of a song. Later, maybe. |
| **ElevenLabs Music** | Yes. Not on the free plan. | Yes. A "composition plan" gives lyrics and style for each section. | Prompt or composition plan, length 3 s to 5–10 min (sources differ) | **Yes: stem separation** endpoint (`POST /v1/music/stem-separation`), 2, 4 or 6 stems. It takes any audio file. | About $0.15 for each minute. Stems: 0.5× (2 stems) to 1× (4 stems) the cost of the song. Plan does not cost credits. | Demo and stems. One key does both. |
| **Stable Audio 2.5 / 3** (Stability AI) | Yes | No vocals | Text, audio-to-audio, inpainting, an "instrument" track type | Makes one instrument part; audio-to-audio can follow a guide track | About $0.20 for each generation | Spike: one instrument part that follows the demo. |
| **Suno** | The developer API is a partner beta only (2026). Suno also has an official MCP server (beta, since 2026-10-28). Unofficial wrappers break Suno's terms. | Yes | — | In the Suno app only | — | Changed 2026-12-24: see [Suno demos through MCP](suno-mcp-demos.md). Never use a wrapper. |
| **Udio** | No API. Downloads stopped after the UMG settlement (October 2025). | — | — | — | — | Do not use. |
| **MiniMax Music** | Closed to new users since 2026-08-20 (reported) | Yes | Lyrics, reference audio | No | — | Do not use. |
| **Stem separation only:** LALAL.AI, AudioShake, Music.AI | LALAL.AI: public API with prepaid minutes. AudioShake: enterprise. | — | Any audio file | Yes | LALAL.AI: from about $18 for 90 minutes | A second stem provider later. |
| **Google Flow Music** (app) | No API of its own. It runs on Lyria. | Yes | Compose screen | Stem downloads in the app | Free to $64 a month | Stays the owner's tool outside the app. Our export already feeds it. |

## What "stems" can mean, and what works

"Instruments are just prompts" (owner). Each instrument is a short prompt, for example "fingerpicked nylon guitar" or "brushed drums, light". There are two ways to turn those prompts into tracks:

1. **One demo, then split it.** Put every instrument prompt into one demo prompt. Make the demo. Split it into stems. The stems stay in time, because they come from one recording. The limit: the splitter names its own stems (vocals, drums, bass, guitar, piano, other). Two guitars come out as one "guitar" stem. This works today with public APIs.
2. **One generation for each instrument.** Send each instrument prompt alone ("only the bass, 92 BPM, G major, 3:00"). Each track sounds like its prompt. The problem: separate generations do not share a beat or chord changes, so they do not play together. This works only when the service follows a guide track (Stable Audio audio-to-audio, Aiode, Suno's Ableton beta). We recommend a spike before we promise it.

**Recommendation:** start with way 1. Keep the instrument prompts in the song from day one, so that way 2 can use them later without a change to the song format.

## Mixes

A "mix" is the songwriter's levels for the stems: volume, mute, solo and pan for each stem. The app keeps the mix in the song (small JSON) and plays it live. "Export mix" writes one audio file.

- **Live playback in sync:** `expo-audio` plays each file in its own player. It does not start several players on the same sample, so stems can drift. `react-native-audio-api` (Software Mansion; the Web Audio API on iOS and Android) has gain and pan nodes and starts sources on one clock. It is a native dependency, so it needs a build. A spike decides.
- **Export a mix:** writing one file from several stems needs an offline render. Check whether `react-native-audio-api` has an offline context. If not, the first version exports the stems and the mix settings, not one mixed file.
- **No server:** all mixing stays on the device. A provider "remix" is a new generation, not a mix.

## Fit on a phone

- **Key:** the same pattern as the helper. One key for each provider in the device keychain (`music.key.google`, `music.key.elevenlabs`). Never in a backup, an export, a log or a song file.
- **Hosts:** Google: `generativelanguage.googleapis.com`. ElevenLabs: `api.elevenlabs.io`. The app calls only the host of the chosen provider, and only when the songwriter taps Make demo or Split.
- **Time:** a full song takes tens of seconds or more. Stem separation "might have high latency" (ElevenLabs docs). The app must show progress, let the songwriter leave the screen, and keep the request if the app goes to the background for a short time. If iOS stops the request, the app says so.
- **Cost:** each tap costs the songwriter money. The app shows the estimated cost before each paid request. **It never retries a paid request without a tap.**
- **File size:** a 3-minute MP3 at 192 kbps is about 4.3 MB. As WAV (44.1 kHz, 16-bit, stereo) it is about 32 MB, and 6 WAV stems are about 190 MB. Keep compressed audio (MP3 or AAC) on the device. Keep audio out of the backup by default, because iCloud Drive and Google Drive space is the songwriter's. Share audio with the system share sheet.
- **Words leave the device:** the lyrics, the sound text and the instrument prompts go to the provider. The Settings screen says so before the songwriter saves a key. `PRIVACY.md` gets a section for each provider.

## Rights

- **Lyria 3.5:** every file carries a SynthID watermark. Google does not claim ownership of output under the Gemini API terms, but we found no clear statement on selling or streaming the music. Call it a demo, for the songwriter's own ears.
- **ElevenLabs:** paid plans include commercial use (check the plan). Zero data retention is for Enterprise only.
- **The songwriter owns the words.** The app sends only the songwriter's own song. It does not add artist names. (Lyria and ElevenLabs refuse many artist-name prompts.)

## Recommendation

Songwriting stays the focus. The music helper is a "hear it" step at the end of a writing session, not a second app. Build it in four phases. Each phase is useful alone, and the owner can stop after any one.

0. **Better hand-off to Flow Music, no AI and no new host.** One tap copies the lyrics with section tags and the sound prompt with the instruments, ready for Flow Music. Add the instrument prompts to the Sound tab. Small, and it helps today.
1. **Make a demo** with the songwriter's own key. First provider: **Google Lyria 3.5**. It is the cheapest ($0.08 for a song), it is the model behind Flow Music, so the sound is familiar, and the same Google key may later serve other Gemini features. The demo is kept with the song, plays in the app and shares with the share sheet.
2. **Split into stems** with ElevenLabs (second key, second provider). It splits a Lyria demo, an ElevenLabs demo, or a Flow Music file that the songwriter imports. ElevenLabs also becomes a second demo provider, with section-by-section composition plans.
3. **Mix on the device:** volume, mute, solo and pan for each stem, kept with the song; export the mix.

Two spikes come before phase 1 and phase 3: real requests to Lyria and ElevenLabs from the app (time, size, cost, how well the demo follows our lyrics and sections), and stems in sync with `react-native-audio-api`.

## Decisions for the owner

1. **Do we add the music helper at all?** It changes the hard lines: new hosts (Google, ElevenLabs) and a second kind of AI. Default if yes: the same rules as the song helper (off by default, invisible when off, the songwriter's own key, a request only on a tap).
2. **First provider:** Google Lyria 3.5 (recommended), or ElevenLabs first (one key gives demo and stems, but about 5 times the cost for each song).
3. **Is it one helper switch or two?** Default: a separate "Music helper" switch, so that a songwriter can use the text helper without music, and the reverse.
4. **Audio in the backup?** Default: no. Audio stays on the device and is shared by hand.

## Proposed epic

**epic: music helper: hear a demo of the song, with stems and a mix (opt-in AI)** (#168, proposed)

Goal: the songwriter taps Make demo and hears the song sung and played, with their lyrics, sections, key, tempo, sound and instruments. They split the demo into one track for each instrument, change the level of each track, and share the result. The music helper is optional, off by default and invisible when off. It uses the songwriter's own key.

Gate: the owner makes a demo of a real song on an iPhone, splits it into stems, mutes the vocal, and shares the mix. Nava turns the music helper off and sees no music AI in the app.

### Success rubric

| # | Criterion | How it is checked | Tier | Pass bar |
|---|---|---|---|---|
| R1 | Off means invisible: no music button or screen, and no request to a music host | e2e with the music helper off: look for music elements; network audit | A | 0 music elements; 0 requests to music hosts |
| R2 | On: the app sends only to the chosen provider's host, one request for each tap, and never retries a paid request by itself | e2e with a mocked endpoint counts requests; unit test of the request queue | A | Requests = taps; 0 other hosts; 0 automatic retries |
| R3 | A music key never leaves the keychain | Scan exports, backup payloads, song files and logs for the key | A | 0 matches |
| R4 | The request carries the song: lyrics in play order with section tags, key, tempo, sound and instrument prompts; Instrumental leaves the lyrics out | Domain tests of the request builder for each provider, with the 3 sample songs | A | All fields present in each case; 0 lyrics when Instrumental is on |
| R5 | The cost shows before each paid request, and the request starts only after the songwriter confirms | Unit test of the cost estimate; e2e: cancel at the cost step sends nothing | A | Estimate within 10% of the provider's price table; 0 requests after Cancel |
| R6 | A failed, cancelled or interrupted request never changes the song or leaves a broken audio file | Domain and adapter tests with a fake provider that fails at each step | A | Song byte-equal after each failure; 0 partial files listed |
| R7 | Deleting a song removes its audio; audio is never in a backup unless the owner changes the default | Store tests; backup payload scan | A | 0 orphan audio files; 0 audio bytes in backup payloads |
| R8 | The demo follows the song | Owner listens to demos of the 3 sample songs and 2 own songs; a script measures tempo | C (and B for tempo) | 4 of 5 follow the section order and sing the lyrics; tempo within ±5 BPM in 4 of 5 |
| R9 | Stems play in sync, and the mix sounds as set | Owner test with a click-track demo on iPhone and Android; unit tests of the mix model (gain, mute, solo) | C and A | No audible drift after 3 minutes; mix model tests pass |
| R10 | The music controls read well on an iPhone and a small phone (320 × 568) | Playwright screenshots at 320, 390 and 1180 wide; owner test on V&V Preview | B and C | Reviewer finds no cut or overlapped control; owner records "yes" |
| R12 | The songwriter plays a demo in the app: play, pause, seek, one demo at a time, and playback stops when the song closes (added 2026-12-16, #176) | Unit tests of the time and seek math; e2e with a fake player on web; owner test on V&V Preview | A and C | All tests pass; owner plays 2 demos, pauses, seeks and records "yes" |
| R11 | Gate: the owner's demo, stems and mix on an iPhone; Nava sees no music AI with the helper off | Gate issue | C | Owner records "yes" for both |

### Order (sub-issues, top first)

This research is #169.

1. #170 `chore: decide the music helper: hosts, providers, keys and backup` (owner). Blocks all others except phase 0.
2. #171 `feat(sound): instrument prompts on the Sound tab, and one tap to copy for Flow Music` (phase 0; no new host). R4.
3. #172 `chore(spike): make a demo and stems from the app with Lyria and ElevenLabs` (time, size, cost, fit). R4, R8.
4. #173 `chore(spike): play stems in sync and mix them on iPhone and Android` (`expo-audio` or `react-native-audio-api`). R9.
5. #174 `feat(domain): the music request and the cost estimate from a song`. R4, R5.
6. #175 `feat(settings): the music helper switch, provider and key`. R1, R2, R3.
7. #176 `feat(music): play a demo in the app` (#183 made and kept the demo). R6, R8, R10, R12.
8. #177 `feat(music): split a demo into stems`. R2, R5, R6, R7.
9. #178 `feat(music): the stem mixer and export of a mix`. R9, R10.
10. #179 `chore: music helper gate on devices` (owner). R11.

## Sources

Checked on 2026-12-14. Most pages are third-party. The session could not open `ai.google.dev` or `elevenlabs.io` directly, so check prices and limits on those pages before the work starts.

- Lyria 3.5 in the Gemini API: [Gemini API docs, music generation](https://ai.google.dev/gemini-api/docs/interactions/music-generation.md.txt), [AI Studio docs](https://aistudio.google.com/docs/music-generation), [aicybr: pricing and guide](https://aicybr.com/blog/google-lyria-3-5-gemini-api-guide), [aicraftjournal: $0.08, no free tier](https://aicraftjournal.com/articles/google-lyria-3-5-gemini-app-api-full-song-0-08-no-free-tier), [Replicate: Lyria 3.5](https://replicate.com/google/lyria-3.5), [fuser.studio: prompt guide](https://fuser.studio/articles/lyria-3-5-prompt-guide), [ppc.land: SynthID, length](https://ppc.land/googles-lyria-3-5-puts-full-length-ai-songs-in-gemini-and-the-api/), [Google forum: distribution rights question](https://discuss.ai.google.dev/t/can-music-generated-with-lyria-3-5-gemini-api-gemini-app-be-distributed-to-streaming-services-through-a-distributor-like-distrokid/191171)
- Lyria RealTime: [Gemini API docs](https://ai.google.dev/gemini-api/docs/realtime-music-generation), [DEV guide](https://dev.to/googleai/lyria-realtime-the-developers-guide-to-infinite-music-streaming-4m1h)
- Flow Music: [themusic.tech review](https://themusic.tech/company/google-flow-music), [veena.studio: plans](https://www.veena.studio/blog/google-flow-music)
- ElevenLabs Music: [Create composition plan](https://elevenlabs.io/docs/api-reference/music/create-composition-plan), [Separate stems](https://elevenlabs.io/docs/es/api-reference/music/separate-stems.md), [musegen: pricing and limits](https://www.musegen.ai/blog/elevenlabs-music-review-2026), [themusic.tech: v2.5, rights](https://themusic.tech/company/elevenlabs-music)
- Suno: [mozartai: partner beta, Nov 2026](https://mozartai.com/developers/compare/does-suno-have-an-api), [tunova: no official API](https://tunova.ai/guides/is-there-an-official-suno-api)
- Udio: [webpronews: downloads stopped](https://www.webpronews.com/udio-halts-ai-song-downloads-after-copyright-settlement-with-umg-warner)
- Stable Audio: [Stability docs](https://docs.stability.ai/stable-audio), [fast.io review](https://fast.io/resources/stability-ai-review-2026/)
- MiniMax and Mureka: [minimax-ai.chat: closed to new users](https://minimax-ai.chat/docs/minimax-music-api/), [apiframe: Mureka](https://apiframe.ai/guides/mureka-api-guide)
- Stem generation and separation: [themusic.tech: stem generators](https://themusic.tech/music/ai-stem-generators), [Stemphonic (arXiv 2602.09891)](https://arxiv.org/html/2602.09891), [DEV: stem splitter API comparison](https://dev.to/stevecase430/ai-stem-splitter-api-comparison-2026-stemsplit-vs-lalalai-vs-moises-with-benchmarks-372l), [Soundverse vs AudioShake](https://www.soundverse.ai/soundverse-vs-audioshake)
