<img src="public/radio.svg" alt="" width="140" align="right">

# Rádio Gympel

Students scan a QR code, request a song and add a dedication from their phone. Presenters review requests in a shared studio, arrange the queue and let everyone know what's playing.

Built by [GKŠM Labs](https://labs.gksm.sk/en) for [Gymnázium Karola Štúra](https://gymmo.edupage.org/) in Modra, Slovakia. The student and presenter interfaces are in **Slovak**. Students don't need an account.

[Run locally](#run-locally) · [Deploy to Cloudflare](docs/deployment.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md) · [EUPL-1.2](LICENSE)

## Run locally

Install [Node.js 24](https://nodejs.org/) and [Bun](https://bun.sh/) (the project pins Bun 1.3.6). From the repository root:

```sh
bun install --frozen-lockfile
bun run cf:dev
```

Open the [student page](http://127.0.0.1:8787/) and the [studio](http://127.0.0.1:8787/studio) in separate tabs. The local studio password is `radio-local`. No Cloudflare account or environment file is required. Search and Turnstile verification need internet access, even with the public test keys.

### Try one request

1. **Student:** Choose **Zadať ručne** (enter manually), fill in the title and artist, then select **Poslať do rádia** (send). **Pridať venovanie** adds an optional dedication.
2. **Presenter:** Sign in with **Prihlásiť sa**. Review the request, choose **Schváliť** (approve) and then **Označiť ako hrajúcu** (mark as playing).
3. **Student:** The status view opens automatically after submission. If you closed it with **Zavrieť**, reopen it with **Moje žiadosti** (my requests). The public **Vo vysielaní** section shows the current track and up to five recently played songs.
4. **Presenter:** Select **Označiť ako odohrané** when the song ends. This moves the track into the studio history.

**Playback is manual.** The studio opens a track or search in Spotify or YouTube. Its buttons update the queue and broadcast history; the presenter starts and stops the audio in the external player.

## Running a show

- **Collect requests.** Download a QR code as SVG or JPG from the studio. It points to the student page on the same domain. Pause requests when the queue is full.
- **Find music.** Search uses YouTube Music with a YouTube fallback through the unofficial [YouTube.js](https://github.com/LuanRT/YouTube.js) library. If search is unavailable, students can paste a Spotify track or YouTube video link, or enter a song manually.
- **Moderate.** Review the song and dedication separately. Duplicate and explicit-content flags are hints. Presenters can omit a dedication, reject a request, move songs with the arrows or skip a track.
- **Check status.** The browser remembers up to 25 private request receipts. Status refreshes every 10 seconds while open, and the public list every 30 seconds. Student polling pauses in hidden tabs.

The public list excludes dedications, recipients, rejected requests and skipped tracks. Private status also omits dedications. The studio can still access requests and dedications stored in D1, even after a presenter hides a dedication.

## How it works

[Next.js](app/) exports the two pages to `out/`. A [Cloudflare Worker](worker/index.ts) serves the API, verifies Turnstile submissions and protects the studio with a signed session cookie. [D1](migrations/) stores the queue, broadcast times and station settings. The [deployment guide](docs/deployment.md) covers new and existing stations.

For development commands, browser tests and the code map, see [Contributing](CONTRIBUTING.md). Please [report security issues privately](SECURITY.md).

## License and credits

The project code is licensed under the [European Union Public Licence, version 1.2](LICENSE) (`EUPL-1.2`).

The [school logo](public/gksm.webp) comes from [GKŠM's EduPage](https://gymmo.edupage.org/). The code license does not grant permission to reuse the school's branding. Replace the logo and school references for your own station. [Space Grotesk](https://fontsource.org/fonts/space-grotesk) is served locally via Fontsource under the SIL Open Font License 1.1. Third-party dependencies retain their own licenses.
