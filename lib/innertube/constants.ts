export const YOUTUBEI_BASE_URL = "https://music.youtube.com/youtubei/v1";
export const YOUTUBE_MUSIC_BASE_URL = "https://music.youtube.com";
export const DEFAULT_API_KEY = process.env.YOUTUBEI_API_KEY ?? "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
export const DEFAULT_VISITOR_DATA =
  process.env.YOUTUBEI_VISITOR_DATA?.trim() ||
  "CgtEUlRtb25pT2R5NCjA-7GSBjIKCgJVUxIEGgAgZQ%3D%3D";
export const MWEB_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
export const DEFAULT_PO_TOKEN = process.env.YOUTUBEI_PO_TOKEN ?? "";
export const DEFAULT_SIGNATURE_TIMESTAMP = process.env.YOUTUBEI_SIGNATURE_TIMESTAMP
  ? Number(process.env.YOUTUBEI_SIGNATURE_TIMESTAMP)
  : undefined;

export const DEFAULT_HEADERS = {
  "content-type": "application/json",
  origin: YOUTUBE_MUSIC_BASE_URL,
  referer: `${YOUTUBE_MUSIC_BASE_URL}/`,
  accept: "*/*",
} as const;

export const INNERTUBE_ENDPOINTS = {
  player: "/player",
  search: "/search",
  browse: "/browse",
  next: "/next",
} as const;
