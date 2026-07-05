import type {
  Album,
  Artist,
  HomeSection,
  Playlist,
  SearchResult,
  Song,
} from "@/lib/models/types";
import type {
  BrowseResponse,
  InnertubeRun,
  InnertubeText,
  MusicCardShelfRenderer,
  MusicResponsiveHeaderRenderer,
  MusicResponsiveListItemRenderer,
  MusicTwoRowItemRenderer,
  NextResponse,
  PageMetadata,
  ParsedBrowseResponse,
  ParsedPlayerResponse,
  ParsedSearchResponse,
  PlayerResponse,
  SearchResponse,
} from "@/lib/innertube/types";

function textFromRuns(runs: InnertubeRun[] = []) {
  return runs.map((run) => run.text ?? "").join("").trim();
}

function getText(text?: InnertubeText) {
  return text?.simpleText ?? textFromRuns(text?.runs);
}

function getThumbnailUrl(thumbnails?: Array<{ url?: string }>) {
  return thumbnails?.at(-1)?.url;
}

function artistFromRun(run?: InnertubeRun): Artist | undefined {
  if (!run?.text) {
    return undefined;
  }

  return {
    id: run.navigationEndpoint?.browseEndpoint?.browseId,
    name: run.text,
  };
}

function splitRuns(runs: InnertubeRun[] = []) {
  return runs.filter((run) => run.text && run.text !== " • ");
}

function parseArtistsFromText(text?: InnertubeText): Artist[] {
  if (!text?.runs?.length) {
    const label = getText(text);
    return label ? [{ name: label }] : [];
  }

  return splitRuns(text.runs)
    .map(artistFromRun)
    .filter((artist): artist is Artist => Boolean(artist));
}

function parseAlbumFromRuns(runs: InnertubeRun[] = []): Album | undefined {
  const albumRun = runs.find((run) => run.navigationEndpoint?.browseEndpoint?.browseId?.startsWith("MPRE"));
  if (!albumRun?.text || !albumRun.navigationEndpoint?.browseEndpoint?.browseId) {
    return undefined;
  }

  return {
    id: albumRun.navigationEndpoint.browseEndpoint.browseId,
    title: albumRun.text,
  };
}

export function parseSongFromListItemRenderer(renderer: MusicResponsiveListItemRenderer): Song | null {
  const columns = renderer.flexColumns ?? [];
  const title = getText(columns[0]?.musicResponsiveListItemFlexColumnRenderer?.text);
  const metadataText = columns[1]?.musicResponsiveListItemFlexColumnRenderer?.text;
  const duration = getText(renderer.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text);
  const videoId =
    renderer.playlistItemData?.videoId ??
    renderer.navigationEndpoint?.watchEndpoint?.videoId;

  if (!title || !videoId) {
    return null;
  }

  const artists = parseArtistsFromText(metadataText);
  const album = parseAlbumFromRuns(metadataText?.runs);

  return {
    id: videoId,
    videoId,
    title,
    artists,
    duration,
    thumbnailUrl: getThumbnailUrl(
      renderer.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails,
    ),
    album,
    explicit: false,
    isMusicVideo: false,
  };
}

function browseIdType(browseId?: string) {
  if (!browseId) {
    return undefined;
  }

  if (browseId.startsWith("MPLA") || browseId.startsWith("VLPL") || browseId.startsWith("RDCLAK") || browseId.startsWith("VLRDCLAK")) {
    return "playlist";
  }

  if (browseId.startsWith("MPRE")) {
    return "album";
  }

  if (browseId.startsWith("UC") || browseId.startsWith("FEmusic_library_privately_owned_artist")) {
    return "artist";
  }

  return undefined;
}

function parseCard(renderer: MusicTwoRowItemRenderer): Song | Album | Artist | Playlist | null {
  const title = getText(renderer.title);
  const subtitle = getText(renderer.subtitle);
  const browseId = renderer.navigationEndpoint?.browseEndpoint?.browseId;
  const browseParams = renderer.navigationEndpoint?.browseEndpoint?.params;
  const videoId = renderer.navigationEndpoint?.watchEndpoint?.videoId;
  const thumbnailUrl = getThumbnailUrl(
    renderer.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails,
  );

  if (videoId && title) {
    return {
      id: videoId,
      videoId,
      title,
      artists: parseArtistsFromText(renderer.subtitle),
      duration: undefined,
      thumbnailUrl,
      explicit: false,
      isMusicVideo: false,
    };
  }

  const type = browseIdType(browseId);
  if (!title || !browseId || !type) {
    return null;
  }

  if (type === "album") {
    return {
      id: browseId,
      title,
      thumbnailUrl,
    };
  }

  if (type === "artist") {
    return {
      id: browseId,
      name: title,
      thumbnailUrl,
    };
  }

  return {
    id: browseId,
    title,
    subtitle,
    thumbnailUrl,
    params: browseParams,
  };
}

function getSectionLists(response: BrowseResponse | SearchResponse) {
  const tabs =
    response.contents?.tabbedSearchResultsRenderer?.tabs ??
    response.contents?.singleColumnBrowseResultsRenderer?.tabs ??
    response.contents?.twoColumnBrowseResultsRenderer?.tabs ??
    [];

  const fromTabs = tabs
    .map((tab) => tab.tabRenderer?.content?.sectionListRenderer?.contents ?? [])
    .flat();

  // Also collect from secondaryContents (used by album/playlist detail pages)
  const secondaryContents =
    response.contents?.twoColumnBrowseResultsRenderer?.secondaryContents?.sectionListRenderer?.contents ?? [];

  return [...fromTabs, ...secondaryContents];
}

function extractMetadata(response: BrowseResponse): PageMetadata | undefined {
  // 1. musicImmersiveHeaderRenderer (artist pages)
  const immersive = response.header?.musicImmersiveHeaderRenderer;
  if (immersive) {
    return {
      title: getText(immersive.title),
      description: getText(immersive.description),
      thumbnailUrl: getThumbnailUrl(immersive.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails),
    };
  }

  // 2. musicResponsiveHeaderRenderer (album/playlist detail pages — inside tabs)
  const tabs = response.contents?.twoColumnBrowseResultsRenderer?.tabs ?? [];
  const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? [];
  for (const section of sections) {
    const header = section.musicResponsiveHeaderRenderer;
    if (header) {
      const straplineRuns = header.straplineTextOne?.runs ?? [];
      const artistRun = straplineRuns[0];
      return {
        title: getText(header.title),
        subtitle: getText(header.subtitle),
        description: getText(header.description?.musicDescriptionShelfRenderer?.description),
        thumbnailUrl: getThumbnailUrl(header.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails),
        artistName: artistRun?.text,
        artistId: artistRun?.navigationEndpoint?.browseEndpoint?.browseId,
      };
    }
  }

  // 3. Background thumbnail (fallback for albums)
  if (response.background) {
    return {
      thumbnailUrl: getThumbnailUrl(response.background.musicThumbnailRenderer?.thumbnail?.thumbnails),
    };
  }

  return undefined;
}

function processSections(
  sectionList: ReturnType<typeof getSectionLists>,
  sections: HomeSection[],
  songs: Song[],
  albums: Album[],
  artists: Artist[],
  playlists: Playlist[],
) {
  for (const section of sectionList) {
    // ── musicShelfRenderer / musicPlaylistShelfRenderer (song lists) ──
    const shelf = section.musicShelfRenderer ?? section.musicPlaylistShelfRenderer;
    if (shelf) {
      const title = getText(shelf.title) ?? "Section";
      const items = (shelf.contents ?? [])
        .map((item) => item.musicResponsiveListItemRenderer)
        .filter((item): item is MusicResponsiveListItemRenderer => Boolean(item))
        .map(parseSongFromListItemRenderer)
        .filter((item): item is Song => Boolean(item));

      if (items.length) {
        songs.push(...items);
        sections.push({ title, items });
      }
    }

    // ── musicCarouselShelfRenderer (horizontal scrolls) ─────────────
    const carousel = section.musicCarouselShelfRenderer;
    if (carousel) {
      const title =
        getText(carousel.header?.musicCarouselShelfBasicHeaderRenderer?.title) ?? "Collection";
      const items = (carousel.contents ?? [])
        .map((item) => item.musicTwoRowItemRenderer ?? item.musicResponsiveListItemRenderer)
        .map((item) => {
          if (!item) {
            return null;
          }
          if ("flexColumns" in item || "playlistItemData" in item) {
            return parseSongFromListItemRenderer(item);
          }
          return parseCard(item);
        })
        .filter((item): item is Song | Album | Artist | Playlist => Boolean(item));

      for (const item of items) {
        if ("videoId" in item) {
          songs.push(item);
        } else if ("name" in item) {
          artists.push(item);
        } else if (item.id.startsWith("MPRE")) {
          albums.push(item);
        } else {
          playlists.push(item);
        }
      }

      if (items.length) {
        sections.push({ title, items });
      }
    }

    // ── gridRenderer (new releases / moods grids) ────────────────────
    const grid = section.gridRenderer;
    if (grid) {
      const title =
        getText(grid.header?.gridHeaderRenderer?.title) ?? "Collection";
      const items: Array<Song | Album | Artist | Playlist> = [];

      for (const gridItem of grid.items ?? []) {
        if (gridItem.musicTwoRowItemRenderer) {
          const parsed = parseCard(gridItem.musicTwoRowItemRenderer);
          if (parsed) items.push(parsed);
        } else if (gridItem.musicNavigationButtonRenderer) {
          const btn = gridItem.musicNavigationButtonRenderer;
          const btnTitle = getText(btn.buttonText);
          const btnBrowseId = btn.clickCommand?.browseEndpoint?.browseId;
          const btnParams = btn.clickCommand?.browseEndpoint?.params;
          if (btnTitle && btnBrowseId) {
            // leftStripeColor is an ARGB integer — convert to CSS hex, dropping the alpha byte.
            // Use >>> 0 to treat as unsigned 32-bit before masking, otherwise large values
            // like 0xFF8B3FC3 become negative signed ints and the mask gives wrong results.
            const argb = btn.solid?.leftStripeColor;
            const tileColor = argb != null
              ? `#${((argb >>> 0) & 0xFFFFFF).toString(16).padStart(6, "0")}`
              : undefined;
            items.push({
              id: btnBrowseId,
              title: btnTitle,
              params: btnParams,
              tileColor,
            });
          }
        }
      }

      for (const item of items) {
        if ("videoId" in item) {
          songs.push(item);
        } else if ("name" in item) {
          artists.push(item);
        } else if (item.id.startsWith("MPRE")) {
          albums.push(item);
        } else {
          playlists.push(item);
        }
      }

      if (items.length) {
        sections.push({ title, items });
      }
    }

    // ── musicCardShelfRenderer (top result card in search) ──────────
    const card = section.musicCardShelfRenderer;
    if (card) {
      const videoId = card.onTap?.watchEndpoint?.videoId;
      const title = getText(card.title);
      const thumbnailUrl = getThumbnailUrl(card.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);

      if (videoId && title) {
        const topSong: Song = {
          id: videoId,
          videoId,
          title,
          artists: parseArtistsFromText(card.subtitle),
          duration: undefined,
          thumbnailUrl,
          explicit: false,
          isMusicVideo: false,
        };
        songs.push(topSong);
        sections.push({ title: "Top result", items: [topSong] });
      }

      // Also parse inner contents of the card
      const cardItems = (card.contents ?? [])
        .map((item) => item.musicResponsiveListItemRenderer)
        .filter((item): item is MusicResponsiveListItemRenderer => Boolean(item))
        .map(parseSongFromListItemRenderer)
        .filter((item): item is Song => Boolean(item));
      if (cardItems.length) {
        songs.push(...cardItems);
      }
    }

    // ── itemSectionRenderer (inline items in search) ────────────────
    const itemSection = section.itemSectionRenderer;
    if (itemSection) {
      for (const item of itemSection.contents ?? []) {
        if (item.musicResponsiveListItemRenderer) {
          const renderer = item.musicResponsiveListItemRenderer;
          const browseId = renderer.navigationEndpoint?.browseEndpoint?.browseId;
          const videoId = renderer.playlistItemData?.videoId ?? renderer.navigationEndpoint?.watchEndpoint?.videoId;

          if (videoId) {
            // It's a song
            const song = parseSongFromListItemRenderer(renderer);
            if (song) songs.push(song);
          } else if (browseId) {
            // It's a browse item (album/artist/playlist)
            const cols = renderer.flexColumns ?? [];
            const title = getText(cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text);
            const thumbnailUrl = getThumbnailUrl(renderer.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);
            const type = browseIdType(browseId);

            if (type === "album" && title) {
              albums.push({ id: browseId, title, thumbnailUrl });
            } else if (type === "artist" && title) {
              artists.push({ id: browseId, name: title, thumbnailUrl });
            } else if (type === "playlist" && title) {
              const subtitle = getText(cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text);
              playlists.push({ id: browseId, title, subtitle, thumbnailUrl });
            }
          }
        }
        if (item.musicShelfRenderer) {
          const shelfTitle = getText(item.musicShelfRenderer.title) ?? "Results";
          const shelfItems = (item.musicShelfRenderer.contents ?? [])
            .map((si) => si.musicResponsiveListItemRenderer)
            .filter((si): si is MusicResponsiveListItemRenderer => Boolean(si))
            .map(parseSongFromListItemRenderer)
            .filter((si): si is Song => Boolean(si));
          if (shelfItems.length) {
            songs.push(...shelfItems);
            sections.push({ title: shelfTitle, items: shelfItems });
          }
        }
      }
    }
  }
}

function collectBrowseData(response: BrowseResponse | SearchResponse): ParsedBrowseResponse {
  const sections: HomeSection[] = [];
  const songs: Song[] = [];
  const albums: Album[] = [];
  const artists: Artist[] = [];
  const playlists: Playlist[] = [];

  const sectionList = getSectionLists(response);
  processSections(sectionList, sections, songs, albums, artists, playlists);

  const metadata = extractMetadata(response);

  return {
    sections,
    songs,
    albums,
    artists,
    playlists,
    metadata,
  };
}

export function parseBrowseResponse(response: BrowseResponse): ParsedBrowseResponse {
  return collectBrowseData(response);
}

export function parseSearchResponse(response: SearchResponse): ParsedSearchResponse {
  const parsed = collectBrowseData(response);
  const searchResult: SearchResult = {
    songs: parsed.songs,
    albums: parsed.albums,
    artists: parsed.artists,
    playlists: parsed.playlists,
  };

  return {
    ...searchResult,
    sections: parsed.sections,
  };
}

export function parseNextResponse(response: NextResponse) {
  const tabs =
    response.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs ??
    [];

  const songs = tabs
    .map((tab) => tab.tabRenderer?.content?.sectionListRenderer?.contents ?? [])
    .flat()
    .flatMap((content) => content.musicShelfRenderer?.contents ?? [])
    .map((item) => item.musicResponsiveListItemRenderer)
    .filter((item): item is MusicResponsiveListItemRenderer => Boolean(item))
    .map(parseSongFromListItemRenderer)
    .filter((item): item is Song => Boolean(item));

  return songs;
}

/**
 * Extract a clean song title and artist list from a raw YouTube upload title.
 *
 * YouTube music uploads often use formats like:
 *   "Song Name | Movie | Actor1, Actor2 | Composer | Singer"  (Bollywood)
 *   "Song Name (feat. X) - Artist"
 *   "Artist - Song Name (Official Video)"
 *   "Song Name  [Official Audio]"
 *
 * Strategy (mirrors what ArchiveTune Android does via the Next page metadata):
 *  1. Split on " | " — the first segment is usually the song title.
 *  2. Look for a known-artist segment in the remaining pipe segments
 *     (the last segment of a Bollywood title is typically the singer).
 *  3. Strip common suffixes like "(Official Video)", "[Lyric Video]", etc.
 *  4. If the title contains " - ", split it: "Artist - Title" or "Title - Artist".
 */
function extractSongMeta(
  rawTitle: string,
  channelAuthor: string,
): { title: string; artists: string[] } {
  // Strip common video-type suffixes and trailing standalone "Song" word
  // e.g. "Dhun Song | …" → "Dhun", "Kesariya (Official Video)" → "Kesariya"
  const SUFFIX_RE = /[\s\-–|]*(?:\(?\[?(?:Official\s+(?:Music\s+)?(?:Video|Audio|Lyric(?:s|al)?|HD)|Lyric(?:s|al)?(?:\s+Video)?|Audio|HD|Full\s+Video|Video\s+Song)\]?\)?)/gi;
  // Separate pass: strip trailing word "Song" (only when it appears at the end as a standalone word)
  const SONG_WORD_RE = /\s+Song\s*$/i;

  const pipeParts = rawTitle.split(/\s*\|\s*/).map((p) => p.trim()).filter(Boolean);

  if (pipeParts.length >= 2) {
    // First pipe segment = song title (strip suffixes + trailing "Song" word)
    const songTitle = pipeParts[0].replace(SUFFIX_RE, "").replace(SONG_WORD_RE, "").trim();

    // Last pipe segment = singer in Bollywood format; skip if it looks like a movie title or actor list
    // Heuristic: singer segment has ≤ 3 comma-separated names and contains no numbers
    const lastSeg = pipeParts[pipeParts.length - 1];
    const candidateArtists = lastSeg.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
    const looksLikeSinger =
      candidateArtists.length <= 3 &&
      !/\d/.test(lastSeg) &&
      lastSeg !== channelAuthor;

    const artists = looksLikeSinger ? candidateArtists : [channelAuthor];
    return { title: songTitle || rawTitle, artists };
  }

  // "Artist - Title" or "Title - Artist" split
  const dashMatch = rawTitle.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (dashMatch) {
    const a = dashMatch[1].replace(SUFFIX_RE, "").trim();
    const b = dashMatch[2].replace(SUFFIX_RE, "").trim();
    // Whichever part matches the channel author is more likely the artist
    if (channelAuthor && a.toLowerCase().includes(channelAuthor.toLowerCase())) {
      return { title: b, artists: [a] };
    }
    // Otherwise treat first part as artist, second as title (common on YouTube Music)
    return { title: b, artists: [a] };
  }

  // No structure found — use raw title, fall back to channel author for artist
  const cleanTitle = rawTitle.replace(SUFFIX_RE, "").replace(SONG_WORD_RE, "").trim();
  return { title: cleanTitle || rawTitle, artists: [channelAuthor] };
}

export function parsePlayerResponse(response: PlayerResponse): ParsedPlayerResponse {
  const videoDetails = response.videoDetails;
  const videoId = videoDetails?.videoId ?? "";

  // Try to get audio formats from adaptive formats first
  const allFormats = [
    ...(response.streamingData?.adaptiveFormats ?? []),
    ...(response.streamingData?.formats ?? []),
  ];

  // Filter for audio-only formats (they have mimeType starting with "audio/")
  const audioFormats = allFormats.filter(
    (format) => format.url && (format.mimeType?.startsWith("audio/") || format.mimeType?.includes("audio")),
  );

  // Sort by bitrate descending to get the best quality
  const bestFormat = audioFormats.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0] ?? null;

  // Fallback: if no audio-only format, try any format with a URL
  const fallbackFormat = !bestFormat
    ? allFormats.find((f) => f.url)
    : null;

  // Last resort: HLS manifest (returned by iOS client)
  const hlsUrl = response.streamingData?.hlsManifestUrl;

  const streamUrl = bestFormat?.url ?? fallbackFormat?.url ?? hlsUrl ?? null;

  const rawTitle = videoDetails?.title ?? "";
  const channelAuthor = videoDetails?.author ?? "";
  const { title: cleanTitle, artists: cleanArtists } = rawTitle
    ? extractSongMeta(rawTitle, channelAuthor)
    : { title: "Unknown track", artists: channelAuthor ? [channelAuthor] : [] };

  return {
    song: {
      id: videoId,
      videoId,
      title: cleanTitle,
      artists: cleanArtists.map((name, i) => ({
        // Only the first artist gets channelId (it may be the channel); others are extracted from title
        id: i === 0 && cleanArtists[0] === channelAuthor ? videoDetails?.channelId : undefined,
        name,
      })),
      duration: videoDetails?.lengthSeconds,
      thumbnailUrl: getThumbnailUrl(videoDetails?.thumbnail?.thumbnails),
      explicit: false,
      isMusicVideo: false,
    },
    stream: streamUrl
      ? {
          url: streamUrl,
          mimeType: bestFormat?.mimeType ?? fallbackFormat?.mimeType ?? (hlsUrl ? "application/x-mpegURL" : undefined),
          bitrate: bestFormat?.bitrate ?? fallbackFormat?.bitrate,
          audioQuality: (bestFormat as { audioQuality?: string } | null)?.audioQuality,
        }
      : null,
    expiresInSeconds: response.streamingData?.expiresInSeconds,
    playabilityStatus: response.playabilityStatus?.status,
  };
}
