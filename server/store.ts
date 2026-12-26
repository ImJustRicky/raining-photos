import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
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
  at: number;
};

/** `away` is set while a photo is off the floor and could still come back. */
type Kept = Photo & { away?: number };

export type News =
  | { kind: "new"; photo: Photo }
  | { kind: "agent"; agent: Agent }
  | { kind: "left"; name: string }
  | { kind: "gone"; ids: string[] }
  | { kind: "back"; photos: Photo[] };

export type Arrival = Status & {
  project?: string | undefined;
  image?: Buffer | undefined;
  at?: number | undefined;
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

const KEEP = 120;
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

export function openStore(home = HOME) {
  const pictures = join(home, "photos");
  mkdirSync(pictures, { recursive: true, mode: 0o700 });
  const photosFile = join(home, "photos.json");
  const agentsFile = join(home, "agents.json");
  let photos = readJson<Kept[]>(photosFile, []);
  const agents = readJson<Record<string, Agent>>(agentsFile, {});
  const listeners = new Set<(news: News) => void>();

  /** Notes how an agent is doing. Nothing falls for this. */
  function report(status: Status, at = Date.now()) {
    const name = tidy(status.agent, 40);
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

  function add(arrival: Arrival) {
    const agent = tidy(arrival.agent, 40);
    if (!agent) throw new Error("Give the name of the agent.");
    const message = tidy(arrival.message, 220);
    if (!arrival.image && !message)
      throw new Error("Give a picture, a message, or both.");

    let file: string | null = null;
    const id = randomUUID();
    if (arrival.image) {
      if (arrival.image.length > LARGEST)
        throw new Error("The picture is larger than 25 MB.");
      const kind = kindOf(arrival.image);
      if (!kind)
        throw new Error("Only PNG, JPEG, WebP, GIF and AVIF pictures work.");
      file = `${id}.${kind}`;
      writeFileSync(join(pictures, file), arrival.image, { mode: 0o600 });
    }

    const at = arrival.at ?? Date.now();
    const { job, paper } = report(arrival, at);
    const photo: Photo = {
      id,
      agent,
      job,
      project: tidy(arrival.project, 60),
      message,
      paper,
      file,
      at,
    };
    photos.push(photo);
    const old = photos.slice(0, -KEEP);
    photos = photos.slice(-KEEP);
    writeJson(photosFile, photos);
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
    const going = shown().filter((photo) => !id || photo.id === id);
    const now = Date.now();
    for (const photo of going) photo.away = now;
    writeJson(photosFile, photos);
    if (going.length) say({ kind: "gone", ids: going.map(({ id }) => id) });
  }

  /** Brings back what was put away last. */
  function bringBack() {
    const last = Math.max(0, ...photos.map(({ away }) => away ?? 0));
    const back = photos.filter(({ away }) => last && away === last);
    for (const photo of back) delete photo.away;
    writeJson(photosFile, photos);
    if (back.length) say({ kind: "back", photos: back });
  }

  return {
    add,
    report,
    forget,
    save: write,
    agents: () => Object.values(agents).filter(({ at }) => at),
    all: shown,
    putAway,
    bringBack,
    picture(id: string) {
      const file = photos.find((photo) => photo.id === id)?.file;
      return file ? join(pictures, file) : null;
    },
    listen(tell: (news: News) => void) {
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
  };
}

export type Store = ReturnType<typeof openStore>;
