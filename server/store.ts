import { readTape, type Tape } from "./audio.ts";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { kindOf } from "./kind.ts";

export type Photo = {
  id: string;
  agent: string;
  job: string;
  project: string;
  message: string;
  /** Position in the list of papers. Every agent keeps its own. */
  paper: number;
  /** Name of the picture file, or nothing for a written note. */
  file: string | null;
  tape?: Tape;
  at: number;
};

/** `away` is set while a photo is off the floor and could still come back. */
type Kept = Photo & { away?: number; thrown?: boolean };

export type News =
  | { kind: "new"; photo: Photo }
  | { kind: "agent"; agent: Agent }
  | { kind: "left"; name: string }
  | { kind: "gone"; ids: string[] }
  | { kind: "back"; photos: Photo[] };

export type Arrival = Status & {
  project?: string | undefined;
  fileName?: string;
  image?: Buffer | undefined;
  at?: number | undefined;
  /** It comes from a folder, not from somebody who works. */
  quiet?: boolean | undefined;
};

export type Agent = {
  name: string;
  paper: number;
  job: string;
  /** What it does right now, in its own words. */
  doing: string;
  /** From 0 to 100, or nothing when it cannot be said. */
  progress: number | null;
  state: State;
  /** The program it runs in, when that is known. */
  program?: string | undefined;
  at: number;
};

export const STATES = ["working", "waiting", "done"] as const;
export type State = (typeof STATES)[number];

export type Status = {
  agent: string;
  job?: string | undefined;
  message?: string | undefined;
  /** Nothing at all forgets the last one. */
  progress?: number | null | undefined;
  state?: State | undefined;
  program?: string | undefined;
};

/** The floor shows the latest few, the albums show all of them. */
const KEEP = 1000;
export const LONGEST_NAME = 80;
const LARGEST = 25 * 1024 * 1024;

export const HOME =
  process.env["RAINING_PHOTOS_HOME"] ?? join(homedir(), ".raining-photos");

const tidy = (text: string | undefined, most: number) =>
  (text ?? "").replace(/\s+/g, " ").trim().slice(0, most);

export function readJson<T>(path: string, otherwise: T) {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return otherwise;
  }
}

export function writeJson(path: string, value: unknown) {
  const half = `${path}.${process.pid}.half`;
  writeFileSync(half, JSON.stringify(value, null, 2), { mode: 0o600 });
  renameSync(half, path);
}

export function openStore(home = HOME, keep = KEEP) {
  const pictures = join(home, "photos");
  mkdirSync(pictures, { recursive: true, mode: 0o700 });
  const photosFile = join(home, "photos.json");
  const agentsFile = join(home, "agents.json");
  let photos = readJson<Kept[]>(photosFile, []);
  const agents = readJson<Record<string, Agent>>(agentsFile, {});
  const listeners = new Set<(news: News) => void>();

  /** Notes how an agent is doing. Nothing falls for this. */
  function report(status: Status, at = Date.now()) {
    const name = tidy(status.agent, LONGEST_NAME);
    if (!name) throw new Error("Give the name of the agent.");
    const key = name.toLowerCase();
    const known = agents[key];
    const { progress, state } = status;
    const sure = typeof progress === "number" && Number.isFinite(progress);
    const agent: Agent = {
      name,
      paper: known?.paper ?? Object.keys(agents).length,
      job: tidy(status.job, 60) || known?.job || "",
      doing: tidy(status.message, 220) || known?.doing || "",
      progress: sure
        ? Math.round(Math.min(100, Math.max(0, progress)))
        : state === "done" && progress !== null
          ? 100
          : progress === null
            ? null
            : (known?.progress ?? null),
      state: STATES.find((one) => one === state) ?? "working",
      program: status.program ?? known?.program,
      at,
    };
    agents[key] = agent;
    save();
    say({ kind: "agent", agent });
    return agent;
  }

  /** Gives a name its paper without putting it on the list. */
  function unlisted(name: string) {
    const agent: Agent = {
      name,
      paper: Object.keys(agents).length,
      job: "",
      doing: "",
      progress: null,
      state: "done",
      at: 0,
    };
    agents[name.toLowerCase()] = agent;
    save();
    return agent;
  }

  /** Not for every word an agent says: several in a row are written once. */
  let saving: NodeJS.Timeout | undefined;
  const write = () => writeJson(agentsFile, agents);
  function save() {
    saving ??= setTimeout(() => {
      saving = undefined;
      write();
    }, 1000).unref();
  }

  /** Takes a name off the list. Its photos and its paper stay. */
  function forget(name: string) {
    const agent = agents[name.toLowerCase()];
    if (!agent) return;
    agent.at = 0;
    save();
    say({ kind: "left", name: agent.name });
  }

  async function receive(arrival: Arrival) {
    const bytes = arrival.image;
    if (!bytes || kindOf(bytes)) return add(arrival);
    if (bytes.length > LARGEST)
      throw new Error("The file is larger than 25 MB.");
    return add(arrival, await readTape(bytes));
  }
  function add(arrival: Arrival, tape?: Tape) {
    const agent = tidy(arrival.agent, LONGEST_NAME);
    if (!agent) throw new Error("Give the name of the agent.");
    const message = tidy(arrival.message, 220);
    if (!arrival.image && !message)
      throw new Error("Give a picture, a message, or both.");

    let file: string | null = null;
    const id = randomUUID();
    if (arrival.image) {
      if (arrival.image.length > LARGEST)
        throw new Error("The picture is larger than 25 MB.");
      const kind = tape?.kind ?? kindOf(arrival.image);
      if (tape) {
        tape.title ||=
          message ||
          tidy(arrival.fileName, 160).replace(/\.\w+$/, "") ||
          "Untitled";
        tape.artist ||= agent;
        tape.album ||= tidy(arrival.job, 60) || "Recordings";
        if (tape.cover) {
          const cover = Buffer.from(tape.cover, "base64");
          tape.cover = id + ".cover." + kindOf(cover);
          writeFileSync(join(pictures, tape.cover), cover, { mode: 0o600 });
        }
      }
      if (!kind)
        throw new Error("Only PNG, JPEG, WebP, GIF and AVIF pictures work.");
      file = `${id}.${kind}`;
      writeFileSync(join(pictures, file), arrival.image, { mode: 0o600 });
    }

    const at = arrival.at ?? Date.now();
    const known = agents[agent.toLowerCase()];
    const { job, paper } = arrival.quiet
      ? (known ?? unlisted(agent))
      : report(arrival, at);
    const photo: Photo = {
      id,
      agent,
      job,
      project: tidy(arrival.project, 60),
      message,
      paper,
      file,
      ...(tape ? { tape } : {}),
      at,
    };
    photos.push(photo);
    const old = photos.slice(0, -keep);
    photos = photos.slice(-keep);
    writeJson(photosFile, photos);
    for (const item of old)
      if (item.tape?.cover)
        rmSync(join(pictures, item.tape.cover), { force: true });
    for (const { file } of old)
      if (file) rmSync(join(pictures, file), { force: true });
    say({ kind: "new", photo });
    return photo;
  }

  const say = (news: News) => {
    for (const tell of listeners) tell(news);
  };
  const shown = () => photos.filter(({ away }) => !away);

  /** Takes one photo, or all of them, off the floor. */
  function putAway(id?: string) {
    const going = id
      ? photos.filter(
          (photo) =>
            photo.id === id && (!photo.away || (photo.tape && !photo.thrown)),
        )
      : shown();
    // Never the same moment twice, or both would come back together.
    const last = Math.max(0, ...photos.map(({ away }) => away ?? 0));
    const now = Math.max(Date.now(), last + 1);
    for (const photo of going) {
      photo.away = now;
      if (id) photo.thrown = true;
    }
    writeJson(photosFile, photos);
    if (going.length) say({ kind: "gone", ids: going.map(({ id }) => id) });
  }

  /** Brings back what was put away last. */
  function bringBack() {
    const last = Math.max(0, ...photos.map(({ away }) => away ?? 0));
    const back = photos.filter(({ away }) => last && away === last);
    for (const photo of back) {
      delete photo.away;
      delete photo.thrown;
    }
    writeJson(photosFile, photos);
    if (back.length) say({ kind: "back", photos: back });
  }

  return {
    add,
    receive,
    report,
    forget,
    save: write,
    agents: () => Object.values(agents).filter(({ at }) => at),
    all: shown,
    /** Also what was cleared from the floor, but nothing that was thrown away. */
    album: () => photos.filter(({ thrown }) => !thrown),
    /** Has this very picture fallen a moment ago? */
    has(image: Buffer) {
      const kind = kindOf(image);
      return photos.slice(-60).some(({ file }) => {
        if (!file?.endsWith(`.${kind}`)) return false;
        const path = join(pictures, file);
        const size = statSync(path, { throwIfNoEntry: false })?.size;
        return size === image.length && readFileSync(path).equals(image);
      });
    },
    putAway,
    bringBack,
    picture(id: string, cover = false) {
      const item = photos.find((photo) => photo.id === id);
      const file = cover ? item?.tape?.cover : item?.file;
      if (!file || !/^[-a-f0-9]+(?:\.cover)?\.[a-z0-9]+$/.test(file))
        return null;
      return file ? join(pictures, file) : null;
    },
    listen(tell: (news: News) => void) {
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
  };
}

export type Store = ReturnType<typeof openStore>;
