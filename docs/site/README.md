# The public pages

Static files. No build step, no script from another host, no analytics.

- `suno/app/` and `suno/preview/`: the return pages of the Suno sign-in. Suno sends the browser to an https page only, not to an app. Each page opens its app (`versesandvinyl://suno` or `versesandvinyl-preview://suno`) with the query that Suno gave. The page sends nothing and keeps nothing. The query holds a one-time code. The code has no use without the verifier, which stays in the keychain of the phone.

If you change the script or the style in a page, change its hash in the Content-Security-Policy too. `app/src/music/suno/__tests__/returnPage.test.ts` fails when they do not agree.

The address of these pages is `RETURN_BASE` in `app/src/music/suno/config.ts`.
