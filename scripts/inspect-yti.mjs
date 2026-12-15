import { JSDOM } from "jsdom";
import { Innertube } from "youtubei.js";

const dom = new JSDOM(
  "<!DOCTYPE html><html><head></head><body></body></html>",
  {
    url: "https://www.youtube.com/",
    referrer: "https://www.youtube.com/",
  },
);
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  location: dom.window.location,
  origin: dom.window.origin,
});
if (!Reflect.has(globalThis, "navigator")) {
  Object.defineProperty(globalThis, "navigator", {
    value: dom.window.navigator,
  });
}

const yt = await Innertube.create({ retrieve_player: true });
const info = await yt.getBasicInfo("dQw4w9WgXcQ");
const format = info.streaming_data?.adaptive_formats?.find((f) =>
  f.mime_type?.startsWith("audio/"),
);
console.log("format mime", format?.mime_type);
console.log("format url exists", !!format?.url);
console.log("format cipher", format?.signature_cipher || format?.cipher);
console.log("player exists", !!yt.session?.player);
console.log("player type", typeof yt.session?.player);
