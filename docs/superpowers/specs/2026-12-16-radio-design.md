# Rádio Gympel

GKŠM students request songs on their phones without an account. Presenters review requests and play the songs in order over the school PA. Omit the date from the header.

## Music search

Links alone would force students to switch apps. The user ruled out iTunes, and the original design assumed a default YouTube Data API quota of 100 searches per day. Use YouTube.js without signing in, trying YouTube Music first and YouTube videos second. Because the interface is unofficial, keep links and manual artist/title entry available during outages.

## Student page

Use one search field. Recognize Spotify, YouTube and YouTube Music links, debounce searches by 300 ms, cancel stale requests and briefly cache results. The server shares results across clients. Students may add a recipient and a short dedication. Verify every submission on the server with Cloudflare Turnstile. A private receipt shows the status without exposing other requests.

## Studio

Provide a password-protected dashboard, visitor QR code and intake switch. Queue approved tracks in arrival order and allow presenters to reorder them. Flag duplicates but keep their dedications separate. Presenters can omit a dedication, reject a request, open or look up a track, and mark it as playing or played. Playback is manual in the original service. Avoid paid filters. Reflect changes on other devices.

## Visual design

Use Space Grotesk, the school logo, an illustrated radio, a bold heading and a wave. Colors: cobalt `#244AD7`, amber `#FFBA00`, ink `#091B45`, ice `#F4F8FF` and white. Use a single column on phones and place the picker beside the illustration on larger screens. Prioritize queue readability in the studio.
