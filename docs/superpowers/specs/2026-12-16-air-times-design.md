# Broadcast times

## Purpose

Students want to know whether they missed their song. Presenters need a record of what happened and when. Other listeners should see what's playing and what just played.

## Goals

1. **My requests:** Show when a song finished or started playing. For other states, show the submission or status change time.
2. **Studio:** Show event times in history and on the current track.
3. **Public page:** Include an on-air strip with the current and most recently played songs and their times.

## Constraints

- Avoid estimates of future play times: presenters can change the order and durations are unreliable.
- Never publish dedications, recipients, rejected requests or skipped requests.
- Reordering a song or hiding a dedication must not overwrite its playback time.

## Approaches

- **Chosen:** Add `started` and `finished` columns, set them on state transitions and return the public overview from `GET /api/requests`. This requires a small migration and no new dependency or endpoint.
- Deriving times from `updated` would be unreliable because other actions change it.
- A separate event log would be excessive for these three views.

## Implementation decisions

- Both columns are nullable. Set `started` on `play` and `finished` on `finish`, `skip` or `reject`.
- For older records, backfill `finished` from `updated`. Leave unknown start times blank.
- Public overview: `now` (track and start time) and `recent` (up to five played tracks and finish times).
- Store server times in epoch milliseconds and display them in Slovak: “dnes o HH:MM” today, otherwise “D. M. o HH:MM”.
- The original design reused the student's 12-second polling interval for the public overview.

The implementer chooses CSS classes and the strip's layout within the existing Christmas theme.
