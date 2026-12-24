---
title: Suno demos through Suno's MCP server (research, December 2026)
module: app, domain
date: 2026-12-24
problem_type: spike
component: music helper, demos, player
severity: medium
tags: [suno, mcp, mcp-apps, oauth, ai-music, demos, hosts, privacy, webview]
---

## Question

Can Verses & Vinyl make demos with Suno through MCP, and play them in the app?

Owner, 2026-12-24: "Curve ball requirement. Start a research thread for supporting Suno mcp". Then, with a screenshot of a Suno card in a chat assistant: "I like how in chat got you can listen to the Suno song generated". The card has two takes. Each take has cover art, a style line, its length and a play button. The chat text says that both takes play while Suno finishes them.

**Short answer:** probably, but two points can stop it: Suno's terms for third-party apps, and sign-in from a phone app. Test these two points first (#242). If one fails, use the hand-off: copy the song for Suno, then import the file (#235).

Issue: #241. Epic: #168. Nothing is built.

**Limits of this research.** The session could not open `suno.com`, `help.suno.com` or `api.suno.com`. The facts below come from search results that quote those pages, and from other developers' pull requests. No request was sent to Suno. Read the terms and the real tool list before any work starts.

## What Suno offers now

- **An official MCP server**, in beta since 2026-10-28: `https://api.suno.com/mcp`. It is for all Suno plans, Free included. The user signs in with their Suno account (OAuth). There is no API key. This replaces "No public API" in the [research of 2026-12-14](ai-music-demos-and-stems.md) as a route for us.
- **The developer API** is different. It is a beta for selected partners, with no public price or sign-up.
- **Tools**, as other developers report them: `audio-create`, `audio-wait`, `audio-retrieve` and `audio-download`. One create request makes two takes. It takes lyrics (maximum 5,000 characters) and a style (maximum 1,000). It needs an idempotency key, which helps to prevent a double charge.
- **An app can call the tools directly.** MCP does not need an AI model or a chat. One developer's text-adventure app does this, but from a server.

## Cost

| | Suno Free | Suno Pro | Lyria now |
|---|---|---|---|
| Price | $0 | $10 a month | $0.08 for a song (Lyria 3 Pro) |
| Credits | 50 a day | 2,500 a month | none |
| One request (2 takes, 10 credits) | 5 requests a day | about $0.04 | not applicable |
| File downloads | about 7 in total, as a trial | 20 a month | no limit from the app |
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

1. **Terms.** Suno's terms forbid robots, scraping, and copies made outside the download channels that Suno provides. We found no rule for or against a third-party app that uses the MCP server. Read the full terms. Ask Suno if they are not clear.
2. **Sign-in return address.** After sign-in, Suno sends the user back to an address. Suno does not document which addresses it accepts. One developer got `invalid_redirect_uri`. Reports say that Suno compares the address exactly. A phone app needs its own scheme (`versesandvinyl://`) or an https address that opens the app. An https address needs our website (#197).
3. **Beta.** Suno can change the tools or stop access. Keep Lyria.

## Our rules

- **No server of ours: possible.** The app can call Suno directly. A report says that registration gives no secret, which is what a phone app needs.
- **New host: needs the owner's yes.** `api.suno.com`, and Suno's player hosts. The app would send lyrics, style and title to Suno, only on a confirmed tap. `PRIVACY.md` and the store labels change in the same PR.
- **New sign-in.** The songwriter needs a Suno account. Keep the token in the device keychain, never in a backup, an export or a log.
- **Off by default**, and one request for each tap, as for Lyria.
- **Never use an unofficial Suno API.** They work around Suno's sign-in and download limits.

## Options

| Option | The songwriter gets | New host | Native build | Risk |
|---|---|---|---|---|
| **A. Suno in the app** | Make demo, two takes, play in the app, Keep a take | Yes | Yes | High until terms and sign-in pass |
| **B. Hand-off** | Copy for Suno, make the song there, import the file as a take | No | No | Low. Each import uses a Suno download |
| **C. Suno in a chat assistant** | What the screenshot shows now. Paste the lyrics from the app into the chat | No | No | None. The takes are not in the app |

**Recommendation:** do the test for option A (#242). It stops at the first check that fails, and the terms and sign-in checks come first. Option B is the fallback. Most of it is planned already: import is #235 in epic #232, and the app has a similar copy for Flow Music.

Option C is the other way to read the request. It works today with no change to the app. It is the better fit only if the songwriter wants to write in the chat, because the takes, ratings and sound settings stay outside the app.

## If the test passes

1. The Demo card gets Suno as a second provider, with "Connect Suno" in Settings.
2. Before the tap, the card shows the cost in Suno credits and "2 takes".
3. Both takes go in the song's list, with the sound settings that made them (epic #207). They play through Suno while online.
4. **Keep** downloads one take, after the app shows that it uses one Suno download. A kept take plays offline.

"Keep" is different from Lyria, where each demo is a file on the device from the start. The demo record must allow a take with no file.

## Sources

Checked on 2026-12-24, through search results only.

- Suno: [MCP page](https://suno.com/mcp), [MCP release note](https://suno.com/release-notes/suno-mcp-beta), [What is Suno MCP](https://help.suno.com/en/articles/14551361), [MCP FAQ](https://help.suno.com/en/articles/14486145), [connect an assistant](https://help.suno.com/en/articles/14551425), [downloads](https://help.suno.com/en/articles/13876865), [credits](https://help.suno.com/en/articles/2417089), [terms](https://suno.com/terms-of-service), [change to the downloads policy](https://suno.com/blog/suno-updates-tos)
- Tools and downloads, from developers: [taleweaver 162](https://github.com/jschm42/taleweaver/pull/162), [taleweaver 165](https://github.com/jschm42/taleweaver/pull/165), [ai-ecoverse skills 765](https://github.com/ai-ecoverse/skills/pull/765)
- Sign-in: [taleweaver 163](https://github.com/jschm42/taleweaver/pull/163)
- Playback: [suno-mcp-rest-bridge](https://github.com/hndrr/suno-mcp-rest-bridge), [its embed page work](https://github.com/hndrr/suno-mcp-rest-bridge/pull/4), [taleweaver 258](https://github.com/jschm42/taleweaver/pull/258), [PortOS 10555](https://github.com/atomantic/PortOS/issues/10555)
- MCP Apps: [the proposal, SEP-1865](https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp)
- Developer API and price: [mozartai](https://mozartai.com/developers/compare/does-suno-have-an-api), [lumimusic: plans](https://lumimusic.ai/blog/suno-pricing), [lumimusic: credits](https://lumimusic.ai/blog/suno-credits)
