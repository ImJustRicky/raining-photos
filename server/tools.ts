import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { readFile, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { z } from "zod";
import { STATES, type Agent, type Photo, type Status } from "./store.ts";

export type Share = Status & {
  project?: string | undefined;
  audio_path?: string | undefined;
  audio_base64?: string | undefined;
  image_path?: string | undefined;
  image_base64?: string | undefined;
};

/** Reads the picture on this side, so both ways in behave the same. */
export async function imageOf(share: Share) {
  share = {
    ...share,
    image_path: share.audio_path ?? share.image_path,
    image_base64: share.audio_base64 ?? share.image_base64,
  };
  if (share.image_path) {
    if (!isAbsolute(share.image_path))
      throw new Error("image_path has to be an absolute path.");
    const info = await stat(share.image_path);
    if (!info.isFile()) throw new Error("Choose a regular file.");
    const size = info.size;
    if (size > 25 * 1024 * 1024)
      throw new Error("The file is larger than 25 MB.");
    return readFile(share.image_path);
  }
  if (share.image_base64)
    return Buffer.from(
      share.image_base64.replace(/^data:[^,]*,/, ""),
      "base64",
    );
  return undefined;
}

const who = {
  agent: z
    .string()
    .min(1)
    .max(80)
    .describe("Your name. Keep it the same every time."),
  job: z
    .string()
    .max(60)
    .optional()
    .describe("What you are working on, in a few plain words."),
};
const how = {
  progress: z
    .number()
    .min(0)
    .max(100)
    .optional()
    .describe("How far the whole job is, in percent. Only an honest guess."),
  state: z
    .enum(STATES)
    .optional()
    .describe("waiting: you need the person. Default: working."),
};

const say = (text: string) => ({ content: [{ type: "text" as const, text }] });

export function makeMcp(rain: {
  share: (share: Share) => Promise<Photo>;
  report: (status: Status) => Promise<Agent>;
  list: () => Promise<Photo[]>;
  address: () => string;
}) {
  const mcp = new McpServer(
    { name: "raining-photos", version: "0.2.0" },
    {
      instructions:
        "Raining Photos is a page on this computer where the person watches their agents work. " +
        "Share your own audio with audio_path. Never share private recordings. Every photo you share falls onto a white floor, on paper in your own colour. " +
        "When you have made something that can be looked at (a screen, a render, a chart, a before and after), " +
        "call share_progress with it: one good picture per meaningful step, unfinished work included, never a series of frames. " +
        "Between photos, call report_status when you start, when you move on to something else, and when you are done; " +
        "the person sees all agents and how far they are in one live list. " +
        "Always use the same agent name, so your paper keeps its colour. " +
        "Leave out pictures with passwords, keys or private messages in them.",
    },
  );

  mcp.registerTool(
    "share_progress",
    {
      title: "Share progress",
      description:
        "Drop audio as a tape, a photo of your work, or a short written note, onto the person's Raining Photos page.",
      inputSchema: {
        ...who,
        message: z
          .string()
          .max(220)
          .optional()
          .describe("One plain line on what the picture shows."),
        audio_path: z
          .string()
          .optional()
          .describe(
            "Absolute path to MP3, M4A, AAC, WAV, Ogg, Opus, FLAC or WebM audio, up to 25 MB.",
          ),
        audio_base64: z.string().optional(),
        image_path: z
          .string()
          .optional()
          .describe("Absolute path of a PNG, JPEG, WebP, GIF or AVIF picture."),
        image_base64: z
          .string()
          .optional()
          .describe("The picture itself, only when there is no file."),
        project: z.string().max(60).optional(),
        ...how,
      },
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
    async (share) => {
      try {
        await rain.share(share);
        return say(`It is falling now: ${rain.address()}`);
      } catch (error) {
        return { ...say((error as Error).message), isError: true };
      }
    },
  );

  mcp.registerTool(
    "report_status",
    {
      title: "Report status",
      description:
        "Tell the person's live list of agents what you are doing right now and how far you are. Nothing falls onto the floor for this.",
      inputSchema: {
        ...who,
        message: z
          .string()
          .min(1)
          .max(220)
          .describe("What you are doing right now, one plain line."),
        ...how,
      },
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
    async (status) => {
      try {
        await rain.report(status);
        return say("Noted.");
      } catch (error) {
        return { ...say((error as Error).message), isError: true };
      }
    },
  );

  mcp.registerTool(
    "list_photos",
    {
      title: "List photos",
      description: "The latest photos and tapes on the page, newest first.",
      inputSchema: { limit: z.number().int().min(1).max(50).default(10) },
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) => {
      const photos = (await rain.list()).slice(-limit).reverse();
      return say(
        photos
          .map(
            ({ agent, job, message, at, tape }) =>
              `${new Date(at).toLocaleTimeString()} ${agent}${job ? ` (${job})` : ""}: ${tape?.title || message || "picture"}`,
          )
          .join("\n") || "Nothing has fallen yet.",
      );
    },
  );

  return mcp;
}
