---
title: Suno demos through Suno's MCP server (research, December 2026)
module: app, domain
date: 2026-12-24
problem_type: spike
component: music helper, demos, player
severity: medium
tags: [suno, mcp, mcp-apps, oauth, ai-music, demos, hosts, privacy, webview]
---

## Update, 2027-01-01

The owner decided to build Suno into the app (`docs/decisions.md`, 2027-01-01; epic #266, #267). What changed after the research below:

- **Terms:** read again. No change in the text.
- **Tools:** we read the real tool list and free answers from the owner's own account. `audio-create` gives the song ids. `audio-wait` and `audio-retrieve` give `status` (`queued`, `streaming`, `complete`, `error`), `song_url` and `metadata.duration`. `account-usage` gives the credits and downloads left.
- **Playback:** Suno's tool text names `https://api.suno.com/v0/audio/<id>/stream`, signed in, for a take that is `streaming` or `complete`. So our own player can play a take, with no web view and no native build. Without a sign-in the address answers 401. **Not tested with a sign-in yet.**
- **Downloads:** `audio-download` with `confirm: false` tells if it will use a download. `confirm: true` uses it.
- **Not seen yet:** the exact answers of `audio-create` and `audio-download`, and the host of the file. The app accepts only files from `suno.com` and `suno.ai`. The checks on a device are in #242.

## Question

Can Verses & Vinyl make demos with Suno through MCP, and play them in the app?

Owner, 2026-12-24: "Curve ball requirement. Start a research thread for supporting Suno mcp". Then, with a screenshot of a Suno card in a chat assistant: "I like how in chat got you can listen to the Suno song generated". The card has two takes. Each take has cover art, a style line, its length and a play button. The chat text says that both takes play while Suno finishes them.

**Short answer:** the sign-in can work, but Suno's terms do not clearly permit it. Get a written answer from Suno before the app sends a song (#242). Until then, use the hand-off: copy the song for Suno, then import the file (#235).

Issue: #241. Epic: #168.

**How sure this is.** On 2026-12-25 we read Suno's terms, its MCP page, its MCP help pages and the public sign-in data of the server. The tool names, the playback facts and the prices still come from other developers' reports and third-party pages. No song was sent to Suno.

## What Suno offers now

- **An official MCP server**, in beta since 2026-10-28: `https://api.suno.com/mcp`. It is for all Suno plans, Free included. The user signs in with their Suno account (OAuth). There is no API key. The server publishes these permissions: `credits:spend`, `download`, `library:read`, `library:search`, `library:write`, `profile:read`, `offline_access` and `api:v0`. So an app can ask to make songs without the permission to download. This replaces "No public API" in the [research of 2026-12-14](ai-music-demos-and-stems.md) as a route for us.
- **The developer API** is different. It is a beta for selected partners, with no public price or sign-up.
- **Tools**, as other developers report them: `audio-create`, `audio-wait`, `audio-retrieve` and `audio-download`. One create request makes two takes. It takes lyrics (maximum 5,000 characters) and a style (maximum 1,000). It needs an idempotency key, which helps to prevent a double charge.
- **An app can call the tools directly.** MCP does not need an AI model or a chat. One developer's text-adventure app does this, but from a server.

## Cost

| | Suno Free | Suno Pro | Lyria now |
|---|---|---|---|
| Price | $0 | $10 a month | $0.08 for a song (Lyria 3 Pro) |
| Credits | 50 a day | 2,500 a month | none |
| One request (2 takes, 10 credits) | 5 requests a day | about $0.04 | not applicable |
| File downloads | Accounts from before 2026-09-03: up to 7 trial downloads. Later accounts: trial downloads now and then. More can be bought | 20 a month | no limit from the app |
| Use of the song | Personal, not commercial | Commercial, for permitted downloads | See the research of 2026-12-14 |

The $0.04 is $10 divided by 250 requests. The 10 credits come from Suno's Create page. We did not confirm that MCP uses the same amount. The Pro price is from third-party pages.

To listen costs less than Lyria. **To keep a file is the limit**: 20 downloads a month on Pro. So the app must not download each take automatically, as it does for Lyria.

## The card in the screenshot

- **What makes it (inference):** the card has Suno's name and look. It is probably Suno's own card, sent by the MCP server and shown by the chat app. The standard for this is MCP Apps: a tool points to a small web page (`ui://`), and the host shows it in a sandbox. We did not see Suno's tool list, so this is not confirmed.
- **Can we show it?** In principle, yes. The app must act as an MCP Apps host in a web view. The app has no web view package now, so this needs `react-native-webview` and a new native build.
- **Can our own player play the takes?** Not reliably. Developers report that Suno's audio addresses now give error 403 without a signed address, and that some audio is encrypted. The replies from `audio-wait` have a web page address, not a file address.
- **Another way:** Suno's embed page (`suno.com/embed/<id>`) in a web view. It is not documented as part of MCP and can change.
- **Playback before the song is complete:** the text in the screenshot says that it works there. One developer reports that the embed page failed before the song was complete, and worked after. Test it on a device.

## What can stop us

1. **Terms: not clear.** We read the [terms](https://suno.com/terms-of-service) (revised 2026-08-10). They do not name MCP, and no clause permits an app like ours.
   - For us: Suno's help says that the server is for "other supported MCP clients" and AI tools that take a custom MCP server. It does not say who is "supported".
   - Against us: users agree not to use Suno "to create, develop or improve any competing products or services". Any use that is not "specifically authorized" is prohibited. Verses & Vinyl makes demos with Lyria, so Suno can say that it competes.
   - Also: users must not "frame" the service without permission. This can apply to Suno's embed page in a web view. A copy of a song by any way other than Suno's download channel is prohibited.
   - **Result: check S1 does not pass yet.** We need a written answer from Suno before the app sends a song.
2. **Sign-in return address: solved on paper, but it needs an https page.** After sign-in, Suno sends the user back to an address. On 2026-12-25 we sent four registration requests to Suno's public endpoint, with a neutral name and example addresses:

   | Return address | Result |
   |---|---|
   | `exampleapp://oauth/callback` (an app scheme) | Refused, `invalid_redirect_uri` |
   | `com.example.app:/oauth/callback` (an app scheme) | Refused, `invalid_redirect_uri` |
   | `https://example.com/oauth/callback` | Accepted, with no secret |
   | `http://127.0.0.1:8765/callback` | Accepted, with no secret (for computers, not for our app) |

   So Suno accepts an app that has no server and no secret (PKCE, S256). But the app cannot use `versesandvinyl://` directly. It needs one static https page that sends the user back to the app, or an https link that opens the app. The website (#197) can hold this page. Suno used the address's domain as the client name (`example.com`), so the sign-in screen will probably show our domain. **Check S2 passes when that page exists.** No person has signed in yet.
3. **Beta.** Suno can change the tools or stop access. Keep Lyria.

## Our rules

- **No server of ours: possible.** The app can call Suno directly. Registration gives no secret, which is what a phone app needs. The sign-in needs one static page on our website.
- **New host.** The owner said yes to a test on 2026-12-25. A released feature needs its own decision. The hosts are `api.suno.com`, `studio-api-prod.suno.com` (sign-in) and Suno's player hosts. The app would send lyrics, style and title to Suno, only on a confirmed tap. `PRIVACY.md` and the store labels change in the same PR.
- **New sign-in.** The songwriter needs a Suno account. Keep the token in the device keychain, never in a backup, an export or a log.
- **Off by default**, and one request for each tap, as for Lyria.
- **Never use an unofficial Suno API.** They work around Suno's sign-in and download limits.

## Options

| Option | The songwriter gets | New host | Native build | Risk |
|---|---|---|---|---|
| **A. Suno in the app** | Make demo, two takes, play in the app, Keep a take | Yes | Yes | High until terms and sign-in pass |
| **B. Hand-off** | Copy for Suno, make the song there, import the file as a take | No | No | Low. Each import uses a Suno download |
| **C. Suno in a chat assistant** | What the screenshot shows now. Paste the lyrics from the app into the chat | No | No | None. The takes are not in the app |

**Recommendation:** ask Suno for a written answer, and stop option A until it comes (#242). Do option B now. Most of it is planned already: import is #235 in epic #232, and the app has a similar copy for Flow Music.

Option C is the other way to read the request. It works today with no change to the app. It is the better fit only if the songwriter wants to write in the chat, because the takes, ratings and sound settings stay outside the app.

## If the test passes

1. The Demo card gets Suno as a second provider, with "Connect Suno" in Settings.
2. Before the tap, the card shows the cost in Suno credits and "2 takes".
3. Both takes go in the song's list, with the sound settings that made them (epic #207). They play through Suno while online.
4. **Keep** downloads one take, after the app shows that it uses one Suno download. A kept take plays offline.

"Keep" is different from Lyria, where each demo is a file on the device from the start. The demo record must allow a take with no file.

## Sources

Checked on 2026-12-24 through search results. Suno's MCP page, terms, and help pages on MCP and downloads were read directly on 2026-12-25.

- Suno: [MCP page](https://suno.com/mcp), [MCP release note](https://suno.com/release-notes/suno-mcp-beta), [What is Suno MCP](https://help.suno.com/en/articles/14551361), [MCP FAQ](https://help.suno.com/en/articles/14486145), [connect an assistant](https://help.suno.com/en/articles/14551425), [downloads](https://help.suno.com/en/articles/13876865), [credits](https://help.suno.com/en/articles/2417089), [terms](https://suno.com/terms-of-service), [change to the downloads policy](https://suno.com/blog/suno-updates-tos)
- Tools and downloads, from developers: [taleweaver 162](https://github.com/jschm42/taleweaver/pull/162), [taleweaver 165](https://github.com/jschm42/taleweaver/pull/165), [ai-ecoverse skills 765](https://github.com/ai-ecoverse/skills/pull/765)
- Sign-in: [taleweaver 163](https://github.com/jschm42/taleweaver/pull/163)
- Playback: [suno-mcp-rest-bridge](https://github.com/hndrr/suno-mcp-rest-bridge), [its embed page work](https://github.com/hndrr/suno-mcp-rest-bridge/pull/4), [taleweaver 258](https://github.com/jschm42/taleweaver/pull/258), [PortOS 10555](https://github.com/atomantic/PortOS/issues/10555)
- MCP Apps: [the proposal, SEP-1865](https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp)
- Developer API and price: [mozartai](https://mozartai.com/developers/compare/does-suno-have-an-api), [lumimusic: plans](https://lumimusic.ai/blog/suno-pricing), [lumimusic: credits](https://lumimusic.ai/blog/suno-credits)
