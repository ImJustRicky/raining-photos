import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { AUDIO } from "./kind.ts";
export type Tape = {
  kind: keyof typeof AUDIO;
  title: string;
  artist: string;
  album: string;
  duration?: number;
  cover?: string;
};
let busy = 0;
export async function readTape(bytes: Buffer) {
  if (busy >= 3)
    throw new Error("Too many tapes at once. Try again in a moment.");
  busy++;
  try {
    const script = fileURLToPath(
      new URL(
        import.meta.url.endsWith(".ts") ? "tags.ts" : "tags.js",
        import.meta.url,
      ),
    );
    return await new Promise<Tape>((resolve, reject) => {
      const child = execFile(
        process.execPath,
        ["--max-old-space-size=96", script],
        { timeout: 5000, killSignal: "SIGKILL", maxBuffer: 2 * 1024 * 1024 },
        (error, result) => {
          try {
            if (!error) return resolve(JSON.parse(result) as Tape);
          } catch {}
          reject(
            new Error(
              "Choose a picture or playable MP3, M4A, AAC, WAV, Ogg, Opus, FLAC or WebM audio.",
            ),
          );
        },
      );
      child.stdin!.on("error", () => {}).end(bytes);
    });
  } finally {
    busy--;
  }
}
