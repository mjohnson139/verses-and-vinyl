# Privacy policy

This policy is also the privacy text for the app store listings. It describes version 1 as designed; it will be checked against the app before release, and any change is made here in public.

**App store label: "Data not collected"**, with the song helper off. Before the helper ships, the store labels must also declare the song content that the helper sends to the AI provider you pick (Anthropic or OpenRouter) when you ask it (epic #59, #162).

## The short version

Verses & Vinyl has no accounts, no ads, no analytics, no trackers, and no AI unless you turn on the song helper. We run no server. Your songs live on your device and in your own iCloud Drive or Google Drive, and we never see them.

## Where your songs are kept

1. **On your device, first.** Every change is saved on your phone or tablet straight away. The app works fully offline.
2. **In your own cloud account, as a backup.** You choose once, on first launch: iCloud Drive (iPhone and iPad) or Google Drive (any device). After that, songs, their saved versions and your settings back up there on their own. They go into a hidden folder that belongs to the app inside your account, so they don't clutter your files.

That's all. There is no copy anywhere else.

## What the app sends, and to whom

The app talks to Apple and Google, as you, about your own files. With the song helper on, it also talks to the one AI provider you pick: Anthropic or OpenRouter (see below):

| When | To | What |
| --- | --- | --- |
| You back up to iCloud Drive | Apple iCloud | Your song files, through Apple's iCloud APIs, under your Apple Account |
| You back up to Google Drive | Google Drive | Your song files, through Google's Drive API, under your Google account |
| You export a song to Google Docs | Google Drive / Docs | That one song, as a new document in your Drive |
| You ask the song helper (only when it is on, with Anthropic picked) | Anthropic | The song, your request, and your API key to sign in |
| You ask the song helper (only when it is on, with OpenRouter picked) | OpenRouter, which passes it to the company that runs the model you picked | The song, your request, the model name, and your OpenRouter key to sign in |
| You open the model list in Settings (OpenRouter only) | OpenRouter | A request for the public list of models. No key and no song |
| You tap Make demo (only when Song demos is on, with Lyria picked) | OpenRouter, which passes it to Google (Lyria) | The song's title, section names, lyrics, sound, instruments, key and tempo, the model name, and your OpenRouter key to sign in |
| You tap Connect Suno or Disconnect Suno (only when Song demos is on) | Suno, and our return page | The app's name and a request to sign in. You sign in on Suno's own page. Suno sends a one-time code through our return page, which opens the app again. The page keeps nothing |
| You tap Make demo with Suno picked | Suno | Before you confirm: your sign-in, to read your credits. After you confirm: the song's title, section names, lyrics, sound, instruments, key and tempo |
| You look at, play or keep a Suno take | Suno | Your sign-in and the id of the take |

It sends nothing to us, because there is no "us" to send to: no server, no account, no ID, no device name, no location, no usage counts.

## The song helper (optional)

The song helper is off by default. When it is off, the app has no AI button or screen and sends nothing to any AI provider.

You can turn the helper on in the app. You then pick a provider and give the app your own API key for it:

- **Anthropic** (the default). The app calls Anthropic directly. Anthropic handles that data under its own terms and privacy policy: https://www.anthropic.com/legal/privacy
- **OpenRouter.** You also pick a model. The app calls OpenRouter directly, and OpenRouter passes your request to the company that runs that model (for example OpenAI, Google or Anthropic). OpenRouter and that company handle the data under their own terms: https://openrouter.ai/privacy

Each key stays in your device keychain. It is never in a backup, an export or a log.

With the helper on, the provider you picked is the one other host the app talks to. The app sends data to it only when you ask the helper (and, for OpenRouter, when you open the model list). It sends the song, your request and your API key (to sign in). It sends nothing at other times, and nothing to the provider you did not pick. We do not see it, because the app calls the provider directly and we run no server.

## Song demos (optional)

Song demos are off by default. When they are off, the app shows no demo button and sends nothing for a demo.

When you turn them on, you can use Google Lyria, Suno, or both.

**Google Lyria** uses your OpenRouter key from the song helper settings. The app sends a song to OpenRouter only when you tap Make demo and confirm the cost. OpenRouter passes it to Google, which runs the Lyria music model. The demo comes back to your device and stays there. Demos are not in your iCloud Drive or Google Drive backup. (Your phone's own device backup can include them, like other app files.) Nothing leaves the device again unless you share a demo yourself.

**Suno** uses your own Suno account. You connect it in Settings and sign in on Suno's page. The app never sees your Suno password. Your Suno sign-in stays in your device keychain. It is never in a backup, an export or a log. The app calls Suno directly, and sends a song only when you tap Make demo and confirm the cost. The songs that Suno makes are saved in your Suno library, and they play from Suno until you keep one on your device. Suno handles that data under its own terms: https://suno.com/privacy

The Suno sign-in needs one web page of ours, because Suno does not send a sign-in straight to an app. The page only opens the app again. It has no cookies and no analytics, and it stores nothing. The company that hosts the page can keep a normal access log for a time. That log can include the one-time code. The code is of no use without a second part that never leaves your device.

Disconnect Suno removes the sign-in from your device and asks Suno to end it.

## What access the app asks for

- **iCloud:** access to the app's own iCloud container. It can't see your other iCloud files.
- **Google, for backup:** access to the app's own hidden folder in your Drive (`drive.appdata`). It can't see your other Drive files.
- **Google, for Docs export:** access only to files the app creates (`drive.file`), asked for the first time you export. iCloud users sign in to Google only if they export to Google Docs.

You can revoke Google access at any time in your Google account settings, and turn off iCloud for the app in your device settings. Your songs stay on your device either way.

## What Apple and Google see

Your backups are stored by Apple or Google under your account, on the terms you already have with them. We have no access to those accounts or files.

## What we never do

- run a server or keep a copy of your songs
- collect analytics, crash reports or usage data
- use device or advertising IDs, cookies or fingerprinting
- show ads
- share anything with anyone, except with the AI provider you picked when you turn on the song helper and ask it
- use AI on your songs, unless you turn on the song helper and ask it

## Deleting your data

Delete a song in the app and it is deleted on your device and in your backup (a tiny marker file stays in the backup so your other devices know it was deleted). Uninstalling the app removes the device copy; your backup stays in your iCloud Drive or Google Drive until you remove it there.

## Young songwriters

The app collects nothing from anyone, at any age, and has no social features. The song helper is off by default.

## Changes

Changes to this policy are made in the public repository, so the history is visible there.

## Contact

Open an issue on the GitHub repository.
