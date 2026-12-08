# MCCIA Feed-O-Meter: realtime

Screens need live updates:

- the projector and presenter laptop: response counts, results and the participant count
- phones: the presenter's current slide, quiz timers and results

The frontend has two interchangeable drivers behind one module (`src/lib/realtime/`), chosen by `NEXT_PUBLIC_REALTIME`:

| Driver           | How                                                                                   | When                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `poll` (default) | Calls the live-state endpoints every 1.5 s (`NEXT_PUBLIC_POLL_INTERVAL_MS`, 1 to 5 s) | Mock mode, and the first production release. **Required**: build these endpoints first |
| `ws`             | WebSocket with the events below                                                       | Optional upgrade once the polling endpoints work                                       |

Polling alone is enough for 30 to 60 participants per session. Build the WebSocket when sessions get larger or you want to cut server load.

## Expected load, in plain numbers

Measured on the mock with the seeded feedback and quiz questions. Sizes are the JSON of one reply.

| Reply                                                  | Size         | Compressed (gzip) |
| ------------------------------------------------------ | ------------ | ----------------- |
| Phone poll (`participant-state`), one question showing | about 2 KB   | under 1 KB        |
| Presenter poll (`live`), with combined results         | about 4.7 KB | about 1.4 KB      |

With the default poll every 1.5 s (`NEXT_PUBLIC_POLL_INTERVAL_MS`):

| Phones in the room | Phone polls per second | Data from the server per second (compressed) | Answers arriving                                        |
| ------------------ | ---------------------- | -------------------------------------------- | ------------------------------------------------------- |
| 30                 | 20                     | 20 KB                                        | up to about 3 per second                                |
| 100                | 67                     | about 60 KB                                  | up to about 7 per second (everyone answers within 15 s) |
| 300                | 200                    | about 180 KB                                 | up to about 20 per second                               |

Add the presenter's laptop and the projector window: 2 more polls every 1.5 s (1.3 per second), each about 1.4 KB compressed. At a 2 s interval the phone polls are 25 percent fewer (100 phones: 50 per second). A phone in a tab that is hidden polls every 5 s, so it costs a third as much.

What takes the load:

- **`GET /sessions/{id}/participant-state`** takes almost all of it (about 98 percent). Cache the combined results per (session, slide, `version`) in memory, answer from that cache, and write `last_seen_at` at most every 10 s per person, so a poll does not need a database write.
- **`POST /sessions/{id}/responses`** is the only write that matters. It is short and indexed (`UNIQUE (session_id, slide_id, participant_id)`).
- A quiz moment is the peak: when the timer starts, every phone is already polling, and answers arrive within seconds. Plan for the "answers arriving" column at the same time as the poll rate.
- The WebSocket driver (optional) removes the poll load: phones then receive small events instead of asking every 1.5 s. Use it when sessions go beyond about 100 phones, or if the server shows strain at the numbers above.

## Changes that happen without a write

Two things change with the clock, not with a database write, so `version` does not move when they happen:

- a quiz timer running out (`quiz_status` goes from `running` to `ended`)
- a self-paced session opening or closing on its schedule (`session.is_open`)

The server must therefore compute `quiz_status` and `is_open` from the database clock **at the moment of each request** (`server_now >= quiz_ends_at` is `ended`). The client applies a reply when `version` changed **or** `quiz_status` or `is_open` changed since the last reply it applied, and applies every reply while a quiz timer is running (`src/lib/realtime/poll.ts`). Do not add caching that returns an old `quiz_status` for the same `version`. (The first build did not apply that reply, so phones stayed on the "locked in" screen after the timer ended. It is fixed and covered by the browser check.)

## 1. Polling endpoints (the fallback, always required)

| Who                                         | Endpoint                                                    | Auth                  |
| ------------------------------------------- | ----------------------------------------------------------- | --------------------- |
| Presenter screen, projector, presenter view | `GET /sessions/{id}/live` → `LiveState`                     | Admin Bearer          |
| Phone                                       | `GET /sessions/{id}/participant-state` → `ParticipantState` | `X-Participant-Token` |

Both responses include:

- `server_now`: the server's current time (ISO 8601, ms). Phones and the projector compute `offset = server_now − (time request sent + round trip / 2)` and show quiz countdowns on server time. A phone whose clock is wrong still shows the right seconds.
- `version`: `sessions.version`, increased on every change in the session. The client ignores a response with the same version **unless** `server_now` moved during a running quiz.

Client behaviour (already built):

- Polls every 1.5 s; every 5 s while the tab is hidden.
- On errors it backs off up to 10 s and shows "Not connected, retrying".
- After the presenter presses a key, it fetches again immediately instead of waiting.

Server notes:

- Keep these endpoints fast (aim for under 50 ms). They are called about 40 times a minute per open screen.
- Cache the combined results per (session, slide, version) in memory or Redis.
- `participant-state` also updates `session_participations.last_seen_at` (online count = seen in the last 30 s). Write it at most every 10 s per participant to spare the database.
- Optional: support `If-None-Match` with an ETag of `version` and return `304`. The client does not need it, but it saves bandwidth.

## 2. WebSocket (optional upgrade)

### Connection

```
wss://<api-host>/ws
```

**No tokens in the URL** (they end up in proxy logs). Authenticate with the first message, within 5 s of connecting:

```json
{ "type": "auth", "role": "presenter", "token": "<admin bearer token>", "session_id": "<uuid>" }
{ "type": "auth", "role": "participant", "token": "<participant token>", "session_id": "<uuid>" }
```

Server replies:

```json
{ "type": "auth.ok", "server_now": "2026-12-13T10:30:06.200Z", "version": 42 }
{ "type": "auth.error", "code": "TOKEN_REVOKED", "message": "This link is no longer active." }
```

`auth.error` uses the same error codes as the HTTP API. After an `auth.error` the server closes the connection with close code `4001` (auth) or `4003` (not in program).

### Channels

The server puts each connection on one channel. Clients do not subscribe by hand.

| Channel                  | Members                | Receives                                                                                              |
| ------------------------ | ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `session:{id}:presenter` | Admin connections      | Everything, with results always included (even when hidden on the projector) and `participants.count` |
| `session:{id}:audience`  | Phones of that session | Phone-safe events: no names except leaderboard display names, no correct answers before the quiz ends |

### Envelope

Every server message:

```json
{
  "type": "slide.changed",
  "session_id": "dcb45404-9b61-4045-a535-4f36e481ba35",
  "version": 43,
  "server_now": "2026-12-13T10:31:00.000Z",
  "data": {}
}
```

Clients compare `version`. If a message's version is more than 1 above the last one seen, a message was missed. The client then calls the polling endpoint once to resynchronise. The server may therefore send **small** events and leave the full state to the polling endpoint.

### Events

| Event                 | Sent to                                                                                        | `data`                                                                                                                                                                                                                    | When                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `session.updated`     | both                                                                                           | `{ status, pace_mode, results_hidden, show_join_strip, opens_at, closes_at }`                                                                                                                                             | start, end, reopen, settings change                                                                         |
| `slide.changed`       | both                                                                                           | presenter: `{ slide: Slide, slide_index, next_slide, slide_state }`. Audience: `{ slide: ParticipantSlide, slide_state }`                                                                                                 | `goto_slide`                                                                                                |
| `results.updated`     | presenter: always. Audience: only when the slide allows results on phones and they are visible | `{ slide_id, response_count, results: SlideResults }`                                                                                                                                                                     | new or changed responses. **At most once per second per session**; coalesce bursts                          |
| `quiz.started`        | both                                                                                           | `{ slide_id, quiz_started_at, quiz_ends_at, time_limit_sec }`                                                                                                                                                             | `start_quiz`                                                                                                |
| `quiz.ended`          | both                                                                                           | presenter: `{ slide_id, results }` (with `is_correct`). Audience: `{ slide_id }`; each phone then fetches its own `quiz_outcome` via `participant-state` (one request per phone, spread over 0 to 500 ms of random delay) | timer reaches `quiz_ends_at` (server-side timer) or `end_quiz`                                              |
| `leaderboard.updated` | both                                                                                           | `{ leaderboard: Leaderboard }` (audience: `participant_id` null)                                                                                                                                                          | after `quiz.ended`, or when a leaderboard slide is shown                                                    |
| `qna.updated`         | both                                                                                           | `{ slide_id, questions: QnaResults["questions"] }` (audience: only visible/answered, `author_name` only if allowed)                                                                                                       | new question, upvote (coalesced), moderation                                                                |
| `participants.count`  | presenter                                                                                      | `{ expected_count, joined_count, online_count, response_count }`                                                                                                                                                          | join and leave, at most every 2 s                                                                           |
| `slide_state.changed` | both                                                                                           | `{ slide_state: SlideState }`                                                                                                                                                                                             | show or hide results, lock or unlock, reset                                                                 |
| `ping` / `pong`       | both                                                                                           | `{}`                                                                                                                                                                                                                      | The server pings every 25 s; the client answers `pong`. No pong for 60 s → the server closes the connection |

Schemas (`Slide`, `ParticipantSlide`, `SlideResults`, `SlideState`, `Leaderboard`, `QnaResults`) are defined in [openapi.yaml](openapi.yaml) and the [API contract](API-CONTRACT.md#schemas).

### Client → server

Over the socket the client only sends `auth` and `pong`. **All actions use the HTTP API**: answers (`POST /sessions/{id}/responses`) and presenter controls (`POST /sessions/{id}/control`). This keeps validation, idempotency and error codes in one place.

### Reconnect

The client reconnects with exponential backoff (1, 2, 4, 8, max 15 s, with jitter). After reconnecting it sends `auth` again and calls the polling endpoint once to resynchronise. While the socket is down, the client polls.

### Hosting note

Vercel (where the frontend runs) cannot hold WebSocket connections, so the WebSocket server runs with the backend. With several backend instances, broadcast through Redis pub/sub (or similar) so every instance can reach every phone.
