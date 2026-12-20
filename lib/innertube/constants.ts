export const YOUTUBEI_BASE_URL = "https://music.youtube.com/youtubei/v1";
export const DEFAULT_API_KEY = process.env.YOUTUBEI_API_KEY ?? "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
export const DEFAULT_VISITOR_DATA =
  process.env.YOUTUBEI_VISITOR_DATA?.trim() ||
  "CgtEUlRtb25pT2R5NCjA-7GSBjIKCgJVUxIEGgAgZQ%3D%3D";
export const INNERTUBE_ENDPOINTS = {
  search: "/search",
  browse: "/browse",
  next: "/next",
} as const;
