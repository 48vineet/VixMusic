export interface Artist {
  id?: string;
  name: string;
  thumbnailUrl?: string;
}

export interface Album {
  id: string;
  title: string;
  thumbnailUrl?: string;
}

export interface MediaMetadata {
  id: string;
  title: string;
  artists: Artist[];
  duration?: string;
  thumbnailUrl?: string;
  album?: Album;
  explicit: boolean;
  isMusicVideo: boolean;
}

export interface Song extends MediaMetadata {
  videoId: string;
}

export interface Playlist {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  thumbnailUrl?: string;
  /** ARGB hex color string (e.g. "#8B3FC3") extracted from musicNavigationButtonRenderer */
  tileColor?: string;
  trackCount?: string;
  author?: Artist;
  songs?: Song[];
  params?: string;
}

export interface SearchSection<T> {
  title: string;
  items: T[];
}

export interface ArtistPage {
  artist: Artist & {
    description?: string;
    subscribers?: string;
    monthlyListeners?: string;
  };
  topSongs: Song[];
  albums: Album[];
  relatedArtists: Artist[];
}

export interface AlbumPage {
  album: Album & {
    artists: Artist[];
    year?: string;
    description?: string;
    songs: Song[];
  };
}

export interface PlaylistPage {
  playlist: Playlist;
}

export interface HomeSection {
  title: string;
  items: Array<Song | Album | Artist | Playlist>;
}

export interface SearchResult {
  songs: Song[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
}
