@AGENTS.md

# VixMusic (repo: archivetune-web)

YouTube Music web client: Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Zustand. There is no database. User data lives in `localStorage`, and the OAuth session lives in an encrypted cookie. "ArchiveTune" is the old name and survives in the `at_` storage keys and the cookie/crypto constants; renaming those would lose users' data.

See `README.md` for setup, env vars and the route list. This file covers what the code doesn't make obvious.

## Commands

```bash
npm run dev        # next dev --webpack (build uses the Next default bundler, so check both)
npm run build
npm run lint       # already fails: 6 errors, 2 warnings. Don't add new ones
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
- Because audio is in a cross-origin iframe, Web Audio cannot process it. Do not capture the tab with `getDisplayMedia` either: it asks for permission every time and the user rejected it. `lib/player/beat.ts` measures a public sample of the song instead.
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
| `at_sidebar` | `open` while the desktop sidebar is kept open |

`lib/storage.ts` has the helpers, but the store, library and stats pages read some keys directly. Change a format in every place. Change likes through the store's `toggleLike` so `likedIds` stays in sync.

## Styling

- Dark theme only. Colors are CSS variables in `app/globals.css`.
- `globals.css` sets `border: none !important` on every element, so Tailwind `border-*` classes do nothing. Use `ring-*`, shadows or backgrounds.
- Its `a { color: inherit }` is not in a layer, so it beats Tailwind's text colors on links. Color links in a CSS file, or color a child element.
- The space beside pages is in the variables `--page-l` and `--page-r` (`globals.css`); the left one grows while the sidebar is kept open. Whatever should run edge to edge, under the sidebar, uses `page-bleed`, and puts its content back with `page-gutters` or, on the line where page titles start, `page-line`. Do not hardcode margins for this.
- The scroll container is a div in `app/layout.tsx`, not `window`.
- Search is a pill at the top center of the content column (an icon in `layout/top-nav.tsx` on mobile). The player is a floating card at the bottom right (`player/music-player-card.tsx`), which can be minimized and starts minimized on phones. Both sit in the content column in `app/layout.tsx`, so they move aside for the side pane, and both use `ui/liquid-metal-border.tsx`. The player's border only shows while a song plays (`active` prop). Each border is its own WebGL context; browsers cap those at about 16, so don't put it on list items. The lyrics/queue side pane appears from `xl`; below that the Lyrics button opens the full player.
- The sidebar (`layout/sidebar.tsx`, `layout/sidebar.css`) is one capsule of the search pill's glass floating over the page, which runs on behind it. It shows icons, and stretches over the page to show names while the pointer or keyboard focus is in it; the CSS variable `--open` (0 or 1) drives every part. Its pin keeps it open and moves the page aside instead. `lib/sidebar.ts` remembers that, with an inline script that sets `data-sidebar` on `<html>` before the first paint. A single glass drop marks the current page and moves on click, before the page has loaded. Below `md` the same content is a `<dialog>` drawer behind the menu button in `top-nav.tsx`. Devices that cannot hover get an extra row to open it.
- The Next dev badge is off (`devIndicators` in `next.config.ts`) because it covered the sidebar's last row.
- The sidebar logo is `public/logo-mark.png` (cut from `images/Logo.png`) in WebGL liquid metal (`MetalLogo` in `layout/sidebar.tsx`, using `ui/metallic-paint.tsx`); the plain image shows until it is ready or if WebGL is missing.
- Song thumbnails from YouTube are 120px. Use `songArtwork(song, size)` from `lib/thumbnail.ts` for anything larger than a list row.
- Use `components/ui/thumbnail.tsx` for artwork; it handles missing images and takes a `fallbackSrc`.
- WebGL light rays (`components/ui/light-rays.tsx`) shine from the top center behind every page. There is one instance, in `app/layout.tsx` behind `#app-scroll`, so it stays put while pages scroll and does not restart between them. Pages must stay transparent; do not give them their own background. It is a still image with reduced motion. The home footer's top fades in over it. The previous liquid background (`ui/liquid-effect-animation.tsx`, `threejs-components`, `public/backgrounds/liquid.jpg`) is no longer used.
- Build every page except home, moods and login from `layout/page.tsx` (`Page`, `PageHeader`, `CoverHeader`, `PageSection`, `SongGrid`, `CardShelf`, `CardGrid`, `FeedSection`, `EmptyState`). It keeps one left line, shared with the home shelves, and one title size. Album, artist and playlist headers are lit by their blurred cover instead of sitting in a box.
- Moods (`app/moods/page.tsx`) is a drifting 3D wall (`ui/drift-wall.tsx`) that fills exactly one screen, so the wheel and touch move the wall, not the page. The columns that hold every mood are zoomed to fit between the sidebar (`--dw-inset`) and the right edge, because names sit at the left of a tile and must stay readable; columns under the sidebar and past the edges only repeat them. Its wheel listener must stay non-passive with `preventDefault`, or touchpads bounce the whole page. Tiles leaving at the top blur under stacked `.drift-wall__glass` layers, placed with the `--dw-fade-from`, `--dw-fade-to` and `--dw-glass-to` variables on the page; keep those layers outside the masked `.drift-wall__view`, or they have nothing to blur. Each mood's cover comes from its own YouTube playlists: one request per mood, kept for a day with `unstable_cache` and streamed to `moods/mood-wall.tsx` as separate promises.
- Page content enters through mist: wrap each block of a new page in `ui/reveal.tsx` (preset of `ui/fade-content.tsx`, gsap ScrollTrigger on `#app-scroll`, the scroll container in `app/layout.tsx`). Its content stays hidden until JavaScript runs. In long lists wrap each row with `stagger={0}`, not the whole list.
- The home hero (`home/home-hero.tsx`) is a "music canvas" of suggested songs, with no panel: `ui/liquid-drag.tsx` draws the cover colors, title and glowing sound waves on one transparent WebGL canvas, placed over the DOM elements marked `data-liquid-title` and `data-liquid-wave`, so lay it out with CSS. Songs come from the "Because you played ..." shelves, or the general feed without history; it does not follow the current track. The waves follow the playing song through `lib/player/beat.ts`: `/api/beat` finds Apple's 30-second sample, the browser measures its bands and tempo, and that repeats in whole bars on the player's clock. It is an estimate, not a live reading; songs without a sample only drift. One wave each for bass, voice and treble, colored from the playing song's cover. Covers must come from hosts that allow cross-origin use (YouTube's do).
- Home replaces the mouse cursor (`ui/target-cursor.tsx`) with brackets that snap onto anything clickable; the selector is in `app/page.tsx`. It hides the system cursor on the whole window while home is open.
- The desktop search pill is frosted glass (`glass` on `LiquidMetalBorder`): page content blurs only inside it, not across the top of the page.
- The home footer (`layout/site-footer.tsx`) shows the name, solid light grey at the top and fully transparent at the bottom, in front of a WebGL glow (`ui/aurora.tsx`). It cancels `main`'s `pb-28` with `-mb-28`, so change those together.
- `cards/{album,artist,playlist}-card.tsx` only re-export from `song-card.tsx`. `FullPlayer` lives in `player-bar.tsx`.

## Not wired up

The README lists some of these as features, but nothing connects them:

- EQ, normalization and crossfade: settings are saved, but `AudioFX` is never used (and can't be with iframe playback).
- Last.fm: settings are saved, but nothing calls `lib/scrobbling/`.
- YouTube history sync: `/api/library/yt?type=history` returns empty; history is local only.

## Deployment

Vercel, via `vercel.json`.

Route files may only export handlers and route config, so put shared state in `lib/`.
