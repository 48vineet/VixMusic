import type {
  Album,
  Artist,
  HomeSection,
  Playlist,
  SearchResult,
  Song,
} from "@/lib/models/types";

export interface InnertubeThumbnail {
  url?: string;
  width?: number;
  height?: number;
}

export interface InnertubeRun {
  text?: string;
  navigationEndpoint?: {
    browseEndpoint?: {
      browseId?: string;
    };
    watchEndpoint?: {
      videoId?: string;
      playlistId?: string;
    };
  };
}

export interface InnertubeText {
  simpleText?: string;
  runs?: InnertubeRun[];
}

export interface MusicResponsiveListItemRenderer {
  playlistItemData?: {
    videoId?: string;
  };
  thumbnail?: {
    musicThumbnailRenderer?: {
      thumbnail?: {
        thumbnails?: InnertubeThumbnail[];
      };
    };
  };
  flexColumns?: Array<{
    musicResponsiveListItemFlexColumnRenderer?: {
      text?: InnertubeText;
    };
  }>;
  fixedColumns?: Array<{
    musicResponsiveListItemFixedColumnRenderer?: {
      text?: InnertubeText;
    };
  }>;
  navigationEndpoint?: {
    watchEndpoint?: {
      videoId?: string;
      playlistId?: string;
    };
    browseEndpoint?: {
      browseId?: string;
    };
  };
  overlay?: unknown;
}

export interface MusicTwoRowItemRenderer {
  title?: InnertubeText;
  subtitle?: InnertubeText;
  thumbnailRenderer?: {
    musicThumbnailRenderer?: {
      thumbnail?: {
        thumbnails?: InnertubeThumbnail[];
      };
    };
  };
  navigationEndpoint?: {
    browseEndpoint?: {
      browseId?: string;
      params?: string;
    };
    watchEndpoint?: {
      videoId?: string;
      playlistId?: string;
    };
  };
}

export interface MusicShelfRenderer {
  title?: InnertubeText;
  contents?: Array<{
    musicResponsiveListItemRenderer?: MusicResponsiveListItemRenderer;
    musicTwoRowItemRenderer?: MusicTwoRowItemRenderer;
  }>;
}

export interface MusicCarouselShelfRenderer {
  header?: {
    musicCarouselShelfBasicHeaderRenderer?: {
      title?: InnertubeText;
    };
  };
  contents?: Array<{
    musicTwoRowItemRenderer?: MusicTwoRowItemRenderer;
    musicResponsiveListItemRenderer?: MusicResponsiveListItemRenderer;
  }>;
}

export interface MusicCardShelfRenderer {
  title?: InnertubeText;
  subtitle?: InnertubeText;
  thumbnail?: {
    musicThumbnailRenderer?: {
      thumbnail?: {
        thumbnails?: InnertubeThumbnail[];
      };
    };
  };
  header?: {
    musicCardShelfHeaderBasicRenderer?: {
      title?: InnertubeText;
    };
  };
  contents?: Array<{
    musicResponsiveListItemRenderer?: MusicResponsiveListItemRenderer;
  }>;
  onTap?: {
    watchEndpoint?: {
      videoId?: string;
      playlistId?: string;
    };
    browseEndpoint?: {
      browseId?: string;
    };
  };
}

export interface MusicResponsiveHeaderRenderer {
  title?: InnertubeText;
  subtitle?: InnertubeText;
  straplineTextOne?: InnertubeText;
  thumbnail?: {
    musicThumbnailRenderer?: {
      thumbnail?: {
        thumbnails?: InnertubeThumbnail[];
      };
    };
  };
  description?: {
    musicDescriptionShelfRenderer?: {
      description?: InnertubeText;
    };
  };
}

export interface MusicNavigationButtonRenderer {
  buttonText?: InnertubeText;
  clickCommand?: {
    browseEndpoint?: {
      browseId?: string;
      params?: string;
    };
  };
  solid?: {
    leftStripeColor?: number;
  };
}

export interface GridRenderer {
  header?: {
    gridHeaderRenderer?: {
      title?: InnertubeText;
    };
  };
  items?: Array<{
    musicTwoRowItemRenderer?: MusicTwoRowItemRenderer;
    musicNavigationButtonRenderer?: MusicNavigationButtonRenderer;
  }>;
}

export interface SectionListContents {
  sectionListRenderer?: {
    contents?: Array<{
      musicShelfRenderer?: MusicShelfRenderer;
      musicPlaylistShelfRenderer?: MusicShelfRenderer;
      musicCarouselShelfRenderer?: MusicCarouselShelfRenderer;
      musicCardShelfRenderer?: MusicCardShelfRenderer;
      musicResponsiveHeaderRenderer?: MusicResponsiveHeaderRenderer;
      gridRenderer?: GridRenderer;
      itemSectionRenderer?: {
        contents?: Array<{
          musicResponsiveListItemRenderer?: MusicResponsiveListItemRenderer;
          musicShelfRenderer?: MusicShelfRenderer;
        }>;
      };
    }>;
  };
}

export interface BrowseResponse {
  contents?: {
    singleColumnBrowseResultsRenderer?: {
      tabs?: Array<{
        tabRenderer?: {
          content?: SectionListContents;
        };
      }>;
    };
    twoColumnBrowseResultsRenderer?: {
      secondaryContents?: SectionListContents;
      tabs?: Array<{
        tabRenderer?: {
          content?: SectionListContents;
        };
      }>;
    };
    tabbedSearchResultsRenderer?: {
      tabs?: Array<{
        tabRenderer?: {
          content?: SectionListContents;
        };
      }>;
    };
  };
  header?: {
    musicImmersiveHeaderRenderer?: {
      title?: InnertubeText;
      description?: InnertubeText;
      thumbnail?: {
        musicThumbnailRenderer?: {
          thumbnail?: {
            thumbnails?: InnertubeThumbnail[];
          };
        };
      };
      subscriptionButton?: {
        subscribeButtonRenderer?: {
          subscriberCountText?: InnertubeText;
        };
      };
    };
  };
  background?: {
    musicThumbnailRenderer?: {
      thumbnail?: {
        thumbnails?: InnertubeThumbnail[];
      };
    };
  };
}

export type SearchResponse = BrowseResponse;

export interface NextResponse {
  contents?: {
    singleColumnMusicWatchNextResultsRenderer?: {
      tabbedRenderer?: {
        watchNextTabbedResultsRenderer?: {
          tabs?: Array<{
            tabRenderer?: {
              content?: SectionListContents;
            };
          }>;
        };
      };
    };
  };
}

export interface PlayerResponse {
  playabilityStatus?: {
    status?: string; // "OK", "UNPLAYABLE", "LOGIN_REQUIRED", etc.
    reason?: string;
  };
  videoDetails?: {
    videoId?: string;
    title?: string;
    lengthSeconds?: string;
    author?: string;
    channelId?: string;
    thumbnail?: {
      thumbnails?: InnertubeThumbnail[];
    };
    isLive?: boolean;
  };
  streamingData?: {
    adaptiveFormats?: Array<{
      itag?: number;
      mimeType?: string;
      url?: string;
      signatureCipher?: string;
      bitrate?: number;
      audioQuality?: string;
      contentLength?: string;
      audioSampleRate?: string;
    }>;
    formats?: Array<{
      itag?: number;
      mimeType?: string;
      url?: string;
      signatureCipher?: string;
      bitrate?: number;
    }>;
    hlsManifestUrl?: string;
    expiresInSeconds?: string;
  };
}

export interface PlayerStream {
  url: string;
  mimeType?: string;
  bitrate?: number;
  audioQuality?: string;
  clientName?: string;
}

export interface ParsedPlayerResponse {
  song: Song;
  stream: PlayerStream | null;
  error?: string;
  expiresInSeconds?: string | number;
  playabilityStatus?: string;
  playabilityReason?: string;
}

export interface PageMetadata {
  title?: string;
  subtitle?: string;
  description?: string;
  thumbnailUrl?: string;
  artistName?: string;
  artistId?: string;
}

export interface ParsedBrowseResponse {
  sections: HomeSection[];
  songs: Song[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  metadata?: PageMetadata;
}

export interface ParsedSearchResponse extends SearchResult {
  sections: HomeSection[];
}
