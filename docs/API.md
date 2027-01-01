# Amhra Dashboard — API & Auth

The dashboard is the browser's only origin. It authenticates with the bot using **httpOnly
cookies** and proxies every bot call through its own route handlers under `app/api`, so the
browser never handles a token. Full account contract: `amhra/docs/ACCOUNTS.md`.

## Session model

| Cookie          | Set by                                   | Sent to bot as     |
| --------------- | ---------------------------------------- | ------------------ |
| `amhra_session` | passkey login/register, Discord callback | `Session <token>`  |
| `amhra_anon`    | visitor link validation (`/api/auth/anon`) | `Anon <token>`   |

Both are `httpOnly`, `SameSite=Lax`, and `Secure` in production. The generic proxy
[`app/api/[...path]/route.ts`](../app/api/[...path]/route.ts) reads whichever cookie is present
and attaches the Authorization header before calling the bot; the browser's JS never sees the
token.

## Auth flows

- **Passkey register:** `registerPasskey()` → `/api/auth/passkey/register/begin` → browser
  WebAuthn ceremony (`@simplewebauthn/browser`) → `/api/auth/passkey/register/finish`, which
  sets the session cookie.
- **Passkey login:** `loginPasskey()` → begin → ceremony → finish (usernameless).
- **Auto relogin:** the session cookie persists (30-day sliding expiry); `useAccount()` calls
  `/api/auth/session` on load and the user is already signed in.
- **Discord:** `/discord` → Discord OAuth → `/api/register?code=…` exchanges the code via the
  bot and sets the session cookie. If a session cookie is already present, the Discord identity
  is *linked* to that account instead of creating a new one.
- **Visitor (anonymous):** `/dashboard/<base64({guildId, auth})>` → `loginAnonymous()` validates
  the token via the bot and stores the `amhra_anon` cookie; the player renders for that guild only.

## Route handlers (dashboard `app/api`)

| Route | Purpose |
| --- | --- |
| `POST /api/auth/passkey/register/begin` · `…/finish` | Passkey registration (finish sets cookie) |
| `POST /api/auth/passkey/login/begin` · `…/finish` | Passkey login (finish sets cookie) |
| `POST /api/auth/passkey/add/begin` · `…/finish` | Add a passkey to the current account |
| `GET /api/auth/session` | Current account, or 401 |
| `POST /api/auth/logout` | Revoke session + clear cookies |
| `POST /api/auth/anon` | Validate visitor token, set anon cookie |
| `POST /api/auth/discord/unlink` | Unlink Discord |
| `GET /api/register?code=…` | Discord OAuth exchange → set cookie → `/dashboard` |
| `GET /api/cover/moving?src=…` | An album's moving cover from Apple Music as one silent mp4, with `Range`. `src` is a path from `songInfo.movingCover`; Apple never sees the viewer |
| `GET /api/cover/edition?src=…` | The cover of another edition of an album, from Apple Music. `src` is a path from `songInfo.otherCovers` |
| `GET /api/cover/video?src=…` | A video's own picture from YouTube, for the page to read its colours. `src` is one of `song.thumbnails`; only YouTube's hosts are fetched |
| `GET /api/cover/logo?src=…` | An artist's name in their own lettering, from Apple Music. `src` is `songInfo.artistLogo.path` |
| `GET/POST /api/[...path]` | Authenticated proxy for all other bot endpoints |

## Player features

Add by URL or live search (any YouTube video link form: `watch`, `youtu.be`, `shorts`,
`music.`/`m.` hosts), add a whole playlist with a preview (`/api/getPlaylistDetail`, then the
`addPlaylist` edit, optionally to play next), play/pause/skip/stop, seek, volume (0–500%), mute,
loop, skip-non-music, drag-reorder queue, remove, history re-queue, quit, radio mode (autoplay
suggestions) and a Suggestions panel (`/api/suggestions/:playerId`).

- **Which player:** `GET /api/players` lists the players the account may open, the one in their
  voice channel first (`mine`), and `voice`, the channel they are in. The Player and Tracks pages
  open theirs and follow them to another channel; DJs, admins and roles with the `players` flag
  can pick others at the top. A player's id is its server's id, with `.<helperId>` after it for a
  helper bot's; bodies send the two apart as `guildId` and `helperId` (`playerTarget()`). A bot
  without this route (404) is asked for `/api/playingGuildIds` instead.
- **Bringing a bot in:** `voice.canJoin` says a bot can be sent to the channel they are in, and
  `GET /api/joinable` lists every channel they may send one to: theirs, and for DJs, admins and
  roles with the `players` flag the others too. `POST /api/join` (`{ guildId, channelId }`) answers
  the player's `id` once the bot is in, or an `error` (`JoinError` in `lib/api/join.ts`). The main
  bot goes, or a helper when it is in another channel. On a bot without these the buttons stay away.
- **More matches:** `POST /api/search` (`{ query, limit, from? }`, `limit` up to 20) answers `results` and
  `next`, the place to go on from, null at the end (200 matches at most). The list under the search field
  asks for the next part with it as `from` when scrolled near its end. A part can be shorter than `limit`,
  and a 500 can be asked again. Without `next` in the reply (an older bot) the list ends there.
- **Loading and stalled songs:** while a song is fetched and nothing plays yet, the player reports
  `loading` (`{ url, title, since, stage }`) and `song` is null. `stage` is what the download is
  busy with: `asking`, `held` (YouTube makes it wait), `otherWay`, `browser`, `downloading`, or null.
  While the playing song has run out of audio, `stalled` is `{ since }` and the song stands at
  `song.startFrom`; the bot starts it again by itself, or moves on. Both are null otherwise and
  absent on older bots. Adding a song is answered after 8 seconds at most, loaded or not.
- **Parts not fetched yet:** `fetchedMs` is how far the playing song is fetched, in its own
  milliseconds, and grows live while it downloads; 0 while the song still waits for its audio,
  null once all of it is there, absent on older bots. The seek bar and the lyrics are grayed out from there on. The bot refuses `setTime` and
  `skipSegment` to such a part with `409` and `error: "processing"`.
- Several people may use one player at once, so an edit says what its sender saw. `skip`,
  `setTime` and `skipSegment` take `detail.url`, the playing song's link, and `skipMixTrack` too:
  once another song plays, or that one is being skipped already, they answer `409` with
  `error: "song-changed"` and do nothing. `removeSong` takes `{ index, url }`: the song is found by
  its link if the queue has moved, and `409` with `error: "song-gone"` means it is not there any
  more. `setQueue` takes `{ queue, before }`, where `before` is the links of the queue as it was
  seen: only what was changed is changed, and songs added or started meanwhile stay so. All of them
  may be left out, and older bots ignore them.
- **Non-music parts:** `nonMusic` holds the playing song's non-music parts as `[from, to]` pairs in
  seconds, empty when it has none and absent on older bots. The seek bar marks them, and says so
  when one is pointed at. While one plays, `skipToTimestamp` is where it ends, and the control bar
  shows a button that sends `skipSegment`.
- **Moving covers:** `songInfo.movingCover` (`{ square?, tall? }`, absent on older bots) says the
  song's album has one on Apple Music. It then grows out of the small cover
  and fills the player page behind everything, `tall` on phones, and shrinks back when the next song
  has none. It has no sound and cannot go into picture-in-picture. It is left out where motion is
  reduced or data is saved, and while the page is hidden. The page downloads it as a whole and keeps
  the last three (`lib/kept-videos.ts`), so coming back to the player shows it at once.
  `nextSongInfo` is the same as `songInfo` for the song that plays next (absent on older bots); its
  covers are fetched ahead, once the playing song's is there.
- **Other covers:** `songInfo.otherMovingCovers` and `otherCovers` (absent on older bots) are those of the
  album's other editions. A click on the full-screen cover, or on the album's in the square, goes to
  the next one and after the last back to the first (`lib/cover-turn.ts`).
- **Artist logos:** `songInfo.artistLogo` (`{ path, width, height, font }`, absent on older bots) is the
  artist's name as they draw it. Over a moving cover it stands at the bottom (at the right on phones), beside a square one in the
  name's place, or on phones as a faint print behind the words. A click says the name. The page reads its pixels (`lib/artist-logo.ts`): the finer its lines, the larger it gets, and if
  they are too fine even then, the plain name is shown, as for artists without one. White, grey and black ones take
  the words' colour. `font` (`{ family, weight, slant, spacing }`, or null) is what the bot's Gemma chose for the
  song's name beside it; `lib/title-font.ts` says which font each family is.
- **Ripples:** the cursor or a finger stirs the full-screen cover like water, and a click or tap makes a
  ring. The waves are worked out on a coarse grid and bend the picture with WebGL (`lib/ripple.ts`), only
  while there are any. Website settings turn them off, remembered by the browser.
- **From one moving cover to the next:** the next comes into focus over the last. The last one's stays for up to
  4 s while the next song loads, instead of shrinking back in between.
- **Which cover:** a switch in the top bar (on phones, in the website settings) picks the video's own picture, the album's cover or the
  moving one over the whole page (the default). The browser remembers it (`lib/cover-choice.ts`). A
  song without the chosen one shows the next best, and what it does not have is grayed out.
- **Glow:** other songs' covers glow in the colours of their edges, brighter near the cursor, and so does the
  shadow behind the words over a moving cover. `GET /api/song/levels/:playerId?part=N`
  answers `{ link, partMs, stepMs, levels }`: how strong the bass, middle and high sounds are, a
  byte each per `stepMs`, in base64. `levels` is null until the song is wholly fetched and on bots
  without the Rust program; the glow then only breathes slowly.
- **Lyrics:** a Lyrics tab backed by `GET /api/lyrics/:playerId?lang=…[&q=…][&source=…]`, answered as
  `{ link, content, delayMs, sources, source, picked }`. `sources` are all that have the song
  ([LRCLIB](https://lrclib.net), YouTube Music, each of the video's subtitles), and `source` the
  one `content` is from; both are absent on older bots, which only know LRCLIB.
  Without `?source=` the bot shows what the person picked before (`picked` is true when there is
  such a pick), then subtitles a person made in `lang`, then its usual order. The menu sends each
  pick to `POST /api/lyrics/:playerId/source` (`{ link, source }`), and `source: null` for "Choose
  automatically"; the answer's `saved` is false for an account with no Discord person behind it.
  `more` says that some sources have yet to answer, and the tab asks again. The timing set
  with `POST /api/lyrics/:playerId/delay` is kept per `source`. `link` is the track the lookup was
  for, so an answer that arrives after a song change is dropped; `content` holds `plain` text
  and/or `synced` lines (`{ time: ms, text }`). Synced lyrics follow playback until you scroll away from the line, and seek on click;
  `?q=` replaces a wrong automatic match with a search.
- **Radio picks:** while the radio is on, the player reports `radioQueue`
  (`{ url, title, channel?, durationMs?, reason? }[]`), the songs it plays once the queue is
  empty, next first. The Queue tab lists them in a section below the queue. The `removeRadioSong`
  edit (`{ url }`) takes one off, and the bot picks another. Without `radioQueue` in the reply (an
  older bot, which put its pick in the queue) the section is left out.
- **Player settings:** loop, radio, skipping non-music parts, crossfade and speed share one dialog,
  opened from the playback bar. `loop`, `autoSuggest` and `autoSkip` are both the edits and their
  one boolean (`{ autoSkip: true }`), and the player reports each under the same name; without
  `autoSkip` in the reply (an older bot) that switch is left out. `403` with `error: "locked"` when a web admin locked it.
- **Crossfade:** the `setCrossfade` edit (`crossfadeMs` ≤ 15000, `skipFadeMs` ≤ 5000).
- **Speed:** the `setSpeed` edit (`{ speed, track? }`, `speed` 0 to 10 on a 0.01 step, pitch
  kept, 0 holding the song silent; queue 1 when `track` is left out). The
  player reports `speed`, and each queue its own `speed`. The song clock runs at `speed`: position is `startFrom + (now - startTime - pausedInMs) * speed`, since the bot
  moves `startTime` and `startFrom` to the moment the speed changed; a queue's `positionMs`
  likewise moves `speed` times as fast as the clock.
- **Volume while dragging:** `setVolume` (`{ volume, dragging? }`) and `setMixTrack` take
  `dragging: true` for the values a slider passes while it is held, sent at most every 80 ms. The
  sound glides to each over 0.1 s, they are left out of the log, and others watching see them at
  their next look. The value it is let go at follows without it. Older bots ignore it.
- **Scheduled plays:** a Scheduled tab backed by `POST /api/schedule/add`
  (`{ guildId, helperId?, url, at?, queue? }`, `at` in epoch ms, `queue` the queue to cut in on, 1 when
  left out) and `POST /api/schedule/respond`
  (`{ guildId, helperId?, id, action: "cancel" | "queue" }`). Pending entries arrive as `schedules` on
  `/api/song/get/:playerId`, each with its `queue`. At its time a scheduled video interrupts whatever is playing, and the
  interrupted track goes back to the head of the queue with a `seek` so it resumes after. Ten
  seconds before, the bot posts a warning in Discord and the entry reports `warning: true`;
  the dashboard shows a banner with the same "Don't cut in" / "Play next instead" choices.
  Leaving `at` out schedules an upcoming premiere for its start (`422` if the video is not one),
  `409` means the bot is not in voice, and adding a premiere through `addSong` answers `202`
  when the bot scheduled it instead of queueing. The bot leaving voice clears its schedules.
- **Tracks (the queues):** a Tracks view edits every queue the guild has like a track editor,
  one lane each, all alike. Queue 1 is the one `/play` fills; up to 8 more (2 to 9) play over it
  at once, each a full player: one song at a time with its own volume, its own songs, a gap of
  silence between songs, loop and pause. `/api/song/get/:playerId` reports `queues: [{ id, volume, gapMs, loop, paused, stalled, playing, loading, queue, dueInMs }]`, queue 1
  first. `id` is the queue's number as a string. `volume` is the queue's own level, linear, under
  the bot's `volume`; for queue 1 it is the same as `mix.mainVolume`. Songs are
  `{ title, url, durationMs, gapBeforeMs }`: `title` is null for a song queued by URL alone, as
  `/play` queues them, whose title and length the dashboard looks up; `durationMs` null when
  unknown; `gapBeforeMs` the silence before the song in place of the queue's gap, null for the
  queue's. `playing` adds `positionMs`; `dueInMs` is how long until the next song while the queue
  waits out a gap. Times are as of the reply and hold still while that queue is `paused`. The
  older `mix: { mainVolume, maxTracks, tracks }` lists queues 2 and up in the same shape, and
  `maxTracks` is how many of those there may be. Edits, named by queue `id`, `"1"` included:
  `addMixTrack` (`{ volume?, gapMs?, loop? }`, a new queue under the lowest free number),
  `removeMixTrack` (`{ track }`; `409` for queue 1, which stays), `setMixTrack`
  (`{ track, volume?, gapMs?, loop?, paused?, dragging? }`), `skipMixTrack` (`{ track }`, the next song now,
  cutting any gap short), `addMixSong` (`{ url, track?, index? }`, on a new queue with the given
  settings when `track` is left out), `removeMixSong` (`{ track, index, url? }`), `moveMixSong`
  and `setMainVolume` (`{ volume }`, queue 1's own level). A queue's `gapMs` is at most 600000
  (10 minutes).
  `moveMixSong` (`{ from: { track, index }, to: { track, index? }, url? }`) drags a queued song
  anywhere: `track` is a queue's id (older dashboards send `null` for queue 1), and as a
  destination `"new"` makes a queue for it; `index` is counted after the song has left, and left
  out means the end. `to.gapMs` (at most 21600000, 6 hours) sets the song's `gapBeforeMs`: where
  the editor dropped it, as silence after the song before it, or after now when it lands first
  on a queue with nothing playing. The editor snaps a dragged song's start or end to the start
  or end of any song on any lane. `url` is what was at `from`, guarding against a reorder landing
  at the same moment. The queue list's sideways drag is a move from `"1"` to `"new"`.
  They answer `501` when more than one queue is unavailable, `409` when the bot is not in voice,
  `422` when the bot has as many queues as it can or a queue past the first is full (100 songs),
  and `404` for a queue, song or video that is gone. Stopping the player or the bot leaving voice
  clears every queue past the first.
- **Overview (admin):** `GET /api/admin/status` returns the bot's version, uptime, memory, Discord
  latency, every server with its voice channel, listeners, now playing and queue, what a staged
  update waits on, the next maintenance window, cache use, and errors in the last 24 hours. The
  page gets it live (below), or polls it every 10 seconds. `POST /api/admin/maintenance` (`{ inMinutes, minutes?, reason? }`)
  schedules a one-off window, and `DELETE` cancels it. `/api/action` also takes
  `applyUpdate` and `restart`. The ones that make the bot exit answer `409` when it
  is not running under its supervisor.
- **Live updates:** `GET /api/stream?topics=player:<playerId>,logs,status` is one connection per page
  (`lib/api/live.ts`) on which the bot sends what changed, as server-sent events whose `data` is
  `{ topic, data }`: a player as `/api/song/get/:playerId` has it (`null` without one), the status as
  `/api/admin/status` has it, and the log as `{ all }` first and `{ add }` after, where a line with an
  id already sent replaces that line. `ping` comes every 15 seconds. While it is down, or the bot is
  too old to have it, `useLive` answers `false` and the hooks poll. `app/api/stream/route.ts` passes it
  on; a proxy in front of the dashboard must not buffer it (`x-accel-buffering: no` tells nginx).
- **Logs (admin):** `GET /api/log` returns `{ content }`, oldest first. A line is `{ id, time, level,
  area, message }`, with `guildId` and `guildName` when it is about a server, `detail` for an error's
  stack, and `count` and `lastTime` when it repeated. Older bots send only a `type`, which
  `lib/api/logs.ts` turns into a level and an area.
- **Font and colour of the player (admin, Bot settings flag):** `GET /api/admin/looks` gives the added
  fonts. `GET /api/admin/looks/artists?q=` finds artists of songs looked up so far, by name, album or song, and
  `GET /api/admin/looks/artist/:id` gives one: their title font (set by hand, chosen by the model) and a song of each
  known album, with its colour. `POST /api/admin/looks/artist/:id` `{ font, of }` and
  `POST /api/admin/looks/album/:id` `{ colour, of }` set them for everyone, with `null` the automatic one is back;
  `POST /api/admin/looks/again` `{ artistId? }` has the model choose again. `GET /api/admin/fonts/search?q=`
  searches Google Fonts and Fontsource, `GET /api/admin/fonts/:id/sample` is a font file with the letters of its own name,
  `POST /api/admin/fonts` `{ id }` adds one, `POST /api/admin/fonts/:id` `{ look }` tells the model something else of
  it, `DELETE /api/admin/fonts/:id` removes it. 404 for all from an older bot.
- **Song links:** which song of MusicBrainz a video is linked to. `GET /api/song-links/:videoId` gives the song, whose
  choice it is, and what else there is to choose with how many people did (`SongLinks` in `lib/api/songLinks.ts`);
  `GET /api/song-links/:videoId/search?title=&artist=` searches. `POST /api/song-links/:videoId` with `{ pick }`,
  `{ wrong }` or `{ pick: null }` (undo) is for the person alone and needs a known Discord user;
  `POST /api/song-links/:videoId/everyone` `{ pick }` is for all (Bot settings flag): `null` is no song, left out lets
  people choose again. `GET /api/admin/song-links` lists the videos that have any. Each player answer has the songs as
  the person asking linked them. 404 without a body from an older bot.
- **Added fonts:** `GET /api/fonts/:id/:version/font.css` and the files it names come from the bot's own disk,
  so a browser never asks Google or Fontsource. `songInfo.titleFont` says which one a title needs.
- **Song cache (admin, Updates & restart flag):** `GET /api/admin/cache` lists the cached songs
  (`{ bytes, maxBytes, songs: [{ id, title, bytes, usedAt, state }] }`, `state` is `idle`, `in-use` or
  `downloading`). `DELETE /api/admin/cache` clears it and `DELETE /api/admin/cache/:id` deletes one song;
  `POST /api/admin/cache/:id/refetch` downloads one again and waits for it, up to a minute (202 when it
  takes longer). A song that is in use or downloading is never touched: clearing skips it, the others answer 409.
- **Administration:** the settings form is generated from `/api/admin/settings/schema`, so new
  bot settings appear without a dashboard release.

## Privacy

The Privacy tab shows what the bot keeps about the signed-in person, keyed by their linked
Discord account, the same choices as `/privacy` in Discord. Listen history, usage history and
voice clips are on until the person turns them off, voice transcripts in the log are off until
they turn them on; turning one off deletes what it kept.

| Bot route | Purpose |
| --- | --- |
| `GET /api/privacy` | `{ choices, available, stored, topCommands, clipKeepDays }`; `409` with `{ error: "discord-not-linked" }` when no Discord account is linked |
| `POST /api/privacy` | Change choices: any of `listenHistory`, `usageHistory`, `wakeClips`, `transcriptLogs`, `voiceMemory` as booleans. Answers the report plus `deleted` counts |
| `POST /api/privacy/forget` | `{ what: "listenHistory" \| "usageHistory" \| "wakeClips" \| "all" }`: delete data, keep the choices |
| `GET /api/privacy/export` | Everything kept, as JSON; the tab saves it as a file |

## Help tickets

`/help` is the page the privacy policy points to. Signed out (or on a visitor link), it explains
what tickets are for and links to `/login?next=/help`; signed in, it is the dashboard opened on
the Help tab. Anyone signed in opens tickets (question, bug report, privacy or data request,
other) and sees only their own; web admins with the `tickets` flag also see everyone's under
"All tickets" and answer as "Amhra team". Lists refresh every 30 s. Closed tickets are deleted a
year after closing. Routes and limits: the bot's docs/ACCOUNTS.md, "Help tickets".

| Route | Purpose |
| --- | --- |
| `GET /api/tickets` | `{ tickets, staff, waiting }`: own tickets, newest first |
| `POST /api/tickets` | `{ category, subject, body }`; `429` with `too-many-open` / `too-many-today` |
| `GET /api/tickets/:id` | The ticket with `messages` and `view` (`owner` or `staff`) |
| `POST /api/tickets/:id/reply` | `{ body }` |
| `POST /api/tickets/:id/status` | `{ status: "open" \| "closed" }` |
| `GET /api/admin/tickets?status=` | Every ticket, waiting on the team first (Tickets flag) |

## Environment

| Variable | Purpose |
| --- | --- |
| `API_URL` | Bot API base (e.g. `http://localhost:5001/api`), server-side only |
| `NEXT_PUBLIC_URL` | Public dashboard origin for OAuth redirects |
| `NEXT_PUBLIC_INVITE_LINK` | Discord OAuth authorize URL (login/link) |
| `INVITE_LINK` | Plain bot invite for `/invite` |

The bot must set `WEBAUTHN_RP_ID` to this dashboard's registrable domain and `WEBAUTHN_ORIGIN`
to its full origin for passkeys to verify.
