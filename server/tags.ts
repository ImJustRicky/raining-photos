import { parseBuffer } from "music-metadata";
import { readFileSync } from "node:fs";
import { kindOf } from "./kind.ts";

// Runs in a short-lived process. Never follow links in tags.
const data = readFileSync(0);
const { common, format: f } = await parseBuffer(data, undefined, {
  duration: true,
  maxMemoryAllocation: 4194304,
  maxMetadataEntries: 1024,
});
const container = f.container ?? "";
const kind =
  container === "WAVE"
    ? "wav"
    : container === "FLAC"
      ? "flac"
      : container === "Ogg"
        ? "ogg"
        : container === "EBML/webm"
          ? "webm"
          : container.startsWith("ADTS")
            ? "aac"
            : container === "MPEG" && f.codec?.endsWith("Layer 3")
              ? "mp3"
              : data.toString("ascii", 4, 8) === "ftyp"
                ? "m4a"
                : null;
if (
  !kind ||
  !f.sampleRate ||
  !f.numberOfChannels ||
  f.trackInfo?.some((track) => track.type === 1)
)
  process.exit(1);
const clean = (s?: string) =>
  s
    ?.slice(0, 160)
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .trim();
const image = common.picture?.[0]?.data;
const cover = image && image.length <= 1024 * 1024 ? Buffer.from(image) : null;
const type = cover && kindOf(cover);
process.stdout.write(
  JSON.stringify({
    kind,
    title: clean(common.title),
    artist: clean(common.artist),
    album: clean(common.album),
    duration: f.duration,
    cover:
      cover && (type === "jpg" || type === "png")
        ? cover.toString("base64")
        : undefined,
  }),
);
