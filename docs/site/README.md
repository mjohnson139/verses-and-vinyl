# The public pages

Static files. No build step, no script from another host, no analytics.

- `suno/app/` and `suno/preview/`: the return pages of the Suno sign-in. Suno sends the browser to an https page only, not to an app. Each page opens its app (`versesandvinyl://suno` or `versesandvinyl-preview://suno`) with the query that Suno gave. The page sends nothing and keeps nothing. The query holds a one-time code. The code has no use without the verifier, which stays in the keychain of the phone.

If you change the script or the style in a page, change its hash in the Content-Security-Policy too. `app/src/music/suno/__tests__/returnPage.test.ts` fails when they do not agree.

The address of these pages is `RETURN_BASE` in `app/src/music/suno/config.ts`.

## Where the pages are

The owner picked Vercel (2027-01-01). The project is `verses-and-vinyl` in the owner's Vercel account, at https://verses-and-vinyl.vercel.app. It has no build step, no analytics and no link to this repository, so a merge does not publish. After a change here, publish the files of this folder again as a production deployment of that project. Anyone with the address can open the pages, because the sign-in needs that.
