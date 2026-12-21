@AGENTS.md

# VixMusic (repo: archivetune-web)

YouTube Music web client: Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Zustand. There is no database. User data lives in `localStorage`, and the OAuth session lives in an encrypted cookie. "ArchiveTune" is the old name and survives in the `at_` storage keys and the cookie/crypto constants; renaming those would lose users' data.

See `README.md` for setup, env vars and the route list. This file covers what the code doesn't make obvious.

## Commands

```bash
npm run dev        # next dev --webpack (build uses the Next default bundler, so check both)
npm run build
npm run lint       # already fails: 8 errors, 2 warnings. Don't add new ones
npx tsc --noEmit   # passes; keep it clean
cd scripts && python3 -m unittest test_youtube_metadata          # offline
```

There is no JS test runner. `scripts/` only holds a standalone Python metadata lookup tool; the app does not use it.

## Layout

- `app/` - pages and `app/api/` route handlers
- `components/` - `player/`, `layout/`, `home/`, `cards/`, `auth/`, `ui/`
- `lib/innertube/` - YouTube Music API client, client profiles, response parsers
- `lib/player/` - Zustand store, player bridge, up-next/radio, media session
- `lib/lyrics/` - BetterLyrics, LRCLIB and KuGou providers
- `lib/auth/session.ts` - session cookie encryption and token refresh
- `lib/models/types.ts` - shared domain types (`Song`, `Album`, `HomeSection`, ...)

Import with the `@/` alias (repo root).

## Playback

**Audio comes from a hidden YouTube IFrame player.** The server never resolves or proxies audio, so no PO tokens or stream URLs are needed.

1. Album, playlist and library lists call `playTrack(song, queue)` on `usePlayerStore`. Search results and home cards call `playWithRadio(song)` (`lib/player/up-next.ts`), which fills the queue with similar songs. `SongCard` picks radio when it has no `queue` prop.
2. `PlayerBar`, mounted once in `app/layout.tsx`, renders `YouTubeIframePlayer`, which recreates the player when `videoId` changes.
3. `lib/player/audio.ts` holds the player as a module-level singleton. It syncs play/pause/volume both ways with the store, polls time every 250 ms, and calls `next()` when a track ends.
4. On track change, `useAudioPlayer` sets the Media Session, takes missing metadata from `getUpNext()`, updates history, and fetches `/api/lyrics`.

`getUpNext(videoId)` calls `/api/innertube/next` with the song's `RDAMVM<videoId>` radio playlist and caches per session. The queue, track metadata and home recommendations all share it.

Things to know:

- `useAudioPlayer` is used by both `PlayerBar` and `DesktopSidePane`, so its per-track effects run twice. Avoid adding more callers; put non-idempotent side effects elsewhere.
- Because audio is in a cross-origin iframe, Web Audio cannot process it.
- `Song.duration` is a display string (`"3:45"`), but old history entries may hold seconds (`"225"`). Use `parseDuration()`.

## Data fetching

- Discovery pages (home, explore, search, charts, moods, new-releases, album, artist, playlist) are async server components that call `createInnerTube()` and `parseBrowseResponse()` / `parseSearchResponse()` directly, not through our own API routes. They catch errors and render an empty state.
- Home adds client-side shelves on top, built from `at_history`: "Because you played ..." and "Listen again" (`components/home/home-feed.tsx`).
- Library, stats, settings, import and login are client components.
- `InnerTube.search()` is hardcoded to the Songs filter.
- YouTube response shapes change often. Keep parsing in `lib/innertube/parsers.ts` and tolerate missing fields. `/api/library/yt` has its own separate parser.
- InnerTube client versions are hardcoded in several files. Grep for `clientVersion` when bumping.

## Auth

Google device-code flow: `/api/auth/device-code`, then the client polls `/api/auth/poll`, which writes the AES-GCM `at_session` cookie. Use `getAccessToken()`, which refreshes expired tokens; it writes a cookie, so call it from route handlers.

Sign-in is optional: `requireAuth(cb)` deliberately just runs `cb`. `AUTH_SECRET` and the OAuth credentials have public fallbacks in source, so production must set `AUTH_SECRET`.

## Browser storage

| Key | Contents |
| --- | --- |
| `at_liked` | Liked songs |
| `at_history` | Deduplicated history, newest first, max 200 |
| `at_playlists` | Local playlists |
| `at_audio_fx` | EQ, normalization and crossfade settings |
| `at_lastfm` | Last.fm credentials |

`lib/storage.ts` has the helpers, but the store, library and stats pages read some keys directly. Change a format in every place. Change likes through the store's `toggleLike` so `likedIds` stays in sync.

## Styling

- Dark theme only. Colors are CSS variables in `app/globals.css`.
- `globals.css` sets `border: none !important` on every element, so Tailwind `border-*` classes do nothing. Use `ring-*`, shadows or backgrounds.
- The scroll container is a div in `app/layout.tsx`, not `window`.
- Search is a pill at the top center of the content column (an icon in `layout/top-nav.tsx` on mobile). The player is a floating card at the bottom right (`player/music-player-card.tsx`), which can be minimized and starts minimized on phones. Both sit in the content column in `app/layout.tsx`, so they move aside for the side pane, and both use `ui/liquid-metal-border.tsx`. The player's border only shows while a song plays (`active` prop). Each border is its own WebGL context; browsers cap those at about 16, so don't put it on list items. The lyrics/queue side pane appears from `xl`; below that the Lyrics button opens the full player.
- The desktop sidebar is a vertical dock (`ui/dock.tsx`): items grow near the pointer and spill over the page, so its panel must not clip overflow. Item size shrinks on short windows (`useDockItemSize`).
- Song thumbnails from YouTube are 120px. Use `songArtwork(song, size)` from `lib/thumbnail.ts` for anything larger than a list row.
- Use `components/ui/thumbnail.tsx` for artwork; it handles missing images and takes a `fallbackSrc`.
- Home has a WebGL liquid background (`components/ui/liquid-effect-animation.tsx`, from `threejs-components`) behind its content, so home sections must stay transparent. It moves only in response to the pointer, by design. It ripples whatever is in `public/backgrounds/liquid.jpg`, so that image must not contain text. The scene is a session-wide singleton on purpose: the library's `dispose()` leaks listeners that restart rendering. With reduced motion only the still image shows.
- `cards/{album,artist,playlist}-card.tsx` only re-export from `song-card.tsx`. `FullPlayer` lives in `player-bar.tsx`.

## Not wired up

The README lists some of these as features, but nothing connects them:

- EQ, normalization and crossfade: settings are saved, but `AudioFX` is never used (and can't be with iframe playback).
- Last.fm: settings are saved, but nothing calls `lib/scrobbling/`.
- YouTube history sync: `/api/library/yt?type=history` returns empty; history is local only.

## Deployment

Vercel, via `vercel.json`.

Route files may only export handlers and route config, so put shared state in `lib/`.
