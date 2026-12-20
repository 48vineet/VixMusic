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
  MusicResponsiveListItemRenderer,
  MusicTwoRowItemRenderer,
  NextResponse,
  PageMetadata,
  ParsedBrowseResponse,
  ParsedSearchResponse,
  PlaylistPanelVideoRenderer,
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

const DURATION_RE = /^\d+(?::\d{2})+$/;
const SEPARATOR_RE = /^[\s,&•·|]*$/;
const TYPE_LABEL_RE = /^(?:Song|Video|Single|EP|Album|Artist|Playlist|Episode)$/;
const STAT_RE = /^[\d.,]+\s*[KMB]?\s+(?:plays|views|likes)$/i;
const YEAR_RE = /^\d{4}$/;

/** Subtitles mix artists with separators, albums, play counts and durations. */
function isArtistRun(run: InnertubeRun) {
  const text = run.text?.trim() ?? "";
  if (SEPARATOR_RE.test(text)) return false;
  const browseId = run.navigationEndpoint?.browseEndpoint?.browseId;
  if (browseId) return !browseId.startsWith("MPRE");
  return ![DURATION_RE, TYPE_LABEL_RE, STAT_RE, YEAR_RE].some((pattern) => pattern.test(text));
}

function parseArtistsFromText(text?: InnertubeText): Artist[] {
  if (!text?.runs?.length) {
    const label = getText(text);
    return label ? [{ name: label }] : [];
  }

  return text.runs
    .filter(isArtistRun)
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
  const duration =
    getText(renderer.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text) ||
    metadataText?.runs?.find((run) => DURATION_RE.test(run.text?.trim() ?? ""))?.text;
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

function parseQueueSong(renderer?: PlaylistPanelVideoRenderer): Song | null {
  const title = getText(renderer?.title);
  const videoId = renderer?.videoId;
  if (!renderer || !title || !videoId) return null;

  return {
    id: videoId,
    videoId,
    title,
    artists: parseArtistsFromText(renderer.longBylineText),
    duration: getText(renderer.lengthText) || undefined,
    thumbnailUrl: getThumbnailUrl(renderer.thumbnail?.thumbnails),
    album: parseAlbumFromRuns(renderer.longBylineText?.runs),
    explicit: false,
    isMusicVideo: false,
  };
}

export function parseNextResponse(response: NextResponse): Song[] {
  const tabs =
    response.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs ??
    [];

  return tabs
    .flatMap((tab) => tab.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents ?? [])
    .map((item) =>
      parseQueueSong(
        item.playlistPanelVideoRenderer ??
          item.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer,
      ),
    )
    .filter((song): song is Song => Boolean(song));
}
