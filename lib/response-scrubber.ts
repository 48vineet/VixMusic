/**
 * Deep-walks a parsed YouTube API response object and removes ad-related fields,
 * mirroring the logic in youtube-webos/src/adblock.js.
 */
export function scrubAdFields<T>(data: T): T {
  if (!data || typeof data !== "object") {
    return data;
  }

  if (Array.isArray(data)) {
    for (let i = data.length - 1; i >= 0; i--) {
      const item = data[i];
      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        const command = record.command as Record<string, unknown> | undefined;
        const reelWatchEndpoint = command?.reelWatchEndpoint as
          | Record<string, unknown>
          | undefined;
        const adClientParams = reelWatchEndpoint?.adClientParams as
          | Record<string, unknown>
          | undefined;

        if (
          "adSlotRenderer" in record ||
          "tvMastheadRenderer" in record ||
          adClientParams?.isAd === true
        ) {
          data.splice(i, 1);
          continue;
        }
      }
      scrubAdFields(item);
    }
    return data;
  }

  const record = data as Record<string, unknown>;

  if ("adPlacements" in record) {
    delete record.adPlacements;
  }

  if (Array.isArray(record.adSlots) || "adSlots" in record) {
    delete record.adSlots;
  }

  if ("playerAds" in record) {
    delete record.playerAds;
  }

  if ("adSlotRenderer" in record) {
    delete record.adSlotRenderer;
  }

  if ("tvMastheadRenderer" in record) {
    delete record.tvMastheadRenderer;
  }

  if (Array.isArray(record.entries)) {
    record.entries = record.entries.filter((elm) => {
      if (!elm || typeof elm !== "object") return true;
      const entry = elm as Record<string, unknown>;
      const command = entry.command as Record<string, unknown> | undefined;
      const reelWatchEndpoint = command?.reelWatchEndpoint as
        | Record<string, unknown>
        | undefined;
      const adClientParams = reelWatchEndpoint?.adClientParams as
        | Record<string, unknown>
        | undefined;
      return !adClientParams?.isAd;
    });
  }

  for (const key of Object.keys(record)) {
    const value = record[key];
    if (value && typeof value === "object") {
      scrubAdFields(value);
    }
  }

  return data;
}
