import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, isAbsolute, join, resolve } from "node:path";
import {
  HOME,
  readJson,
  writeJson,
  type State,
  type Status,
  type Store,
} from "./store.ts";

type Config = {
  folders: string[];
  /** Look for running agents by their logs. */
  agents?: boolean;
  /** Let pictures fall that agents look at. */
  pictures?: boolean;
};

export const configFile = join(HOME, "config.json");
const seenFile = join(HOME, "seen.json");
const PICTURE =
  /\.(png|jpe?g|webp|gif|avif|mp3|m4a|aac|wav|ogg|opus|flac|webm)$/i;

export const readConfig = () =>
  ({
    folders: [],
    ...readJson<Partial<Config>>(configFile, {}),
  }) as Config;

const named = (folder: string) => {
  const words = folder.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Adds a folder, or takes it off again. */
export function watchFolder(folder: string, on: boolean) {
  const config = readConfig();
  const others = config.folders.filter((path) => path !== folder);
  writeJson(configFile, {
    ...config,
    folders: on ? [...others, folder] : others,
  });
}

/** A folder as a person types it. It is made if only the last part is missing. */
export async function folderFor(typed: string) {
  const path = typed
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^~(?=$|[\\/])/, homedir());
  if (!isAbsolute(path)) throw new Error("Start with ~/ or the whole path.");
  const folder = resolve(path);
  try {
    if (!existsSync(folder)) await mkdir(folder);
    await readdir(folder);
  } catch {
    throw new Error("That folder cannot be opened.");
  }
  return folder;
}

type Fresh = { path: string; folder: string; time: number };
type WhoMade = (
  path: string,
  time: number,
) => Promise<{ agent: string; job: string; state: State } | null>;

/** So many fall at most when a whole heap arrives. */
const AT_ONCE = 12;

/**
 * For agents that cannot connect. One folder per agent, a picture in it, and a
 * line about it in a .txt file with the same name. Pictures that lie loose in
 * the folder fall too.
 */
export function watchFolders(store: Store, whoMade: WhoMade) {
  const seen = readJson<Record<string, number>>(seenFile, {});
  const waiting = new Map<string, string>();

  /** An agent.json that changes is a report, even without a new picture. */
  async function hear(folder: string) {
    const path = join(folder, "agent.json");
    const time = (await stat(path).catch(() => null))?.mtimeMs;
    if (!time || seen[path] === time) return;
    seen[path] = time;
    const { name, ...status } = readJson<Partial<Status> & { name?: string }>(
      path,
      {},
    );
    // Only a name and a job: that says who it is, not what it does.
    if (!status.message && status.progress === undefined && !status.state)
      return;
    store.report({ ...status, agent: name ?? named(basename(folder)) }, time);
    writeJson(seenFile, seen);
  }

  /** Pictures in here that came or changed, once they have stopped growing. */
  async function news(folder: string, again: boolean) {
    const fresh: Fresh[] = [];
    for (const name of await readdir(folder)) {
      if (!PICTURE.test(name) || name.startsWith(".")) continue;
      const path = join(folder, name);
      // A folder with thousands of old pictures is not looked through each time.
      if (!again && seen[path] !== undefined) continue;
      const now = await stat(path).catch(() => null);
      if (!now?.isFile() || seen[path] === now.mtimeMs) continue;
      const state = `${now.mtimeMs} ${now.size}`;
      if (waiting.get(path) === state)
        fresh.push({ path, folder, time: now.mtimeMs });
      else waiting.set(path, state);
    }
    return fresh;
  }

  /** What lies in a folder when it is chosen is old, and stays where it is. */
  async function begin(root: string, folders: string[]) {
    for (const folder of [root, ...folders])
      for (const name of await readdir(folder).catch(() => []))
        if (PICTURE.test(name)) {
          const path = join(folder, name);
          const now = await stat(path).catch(() => null);
          if (now) seen[path] = now.mtimeMs;
        }
    seen[root] = Date.now();
    writeJson(seenFile, seen);
  }

  async function drop({ path, folder, time }: Fresh, loose: boolean) {
    if ((await stat(path)).size > 25 * 1024 * 1024) return;
    const image = await readFile(path);
    if (store.has(image)) return;
    const message = await readFile(path.replace(PICTURE, ".txt"), "utf8").catch(
      () => "",
    );
    const photo = { message, image, fileName: basename(path), at: time };
    const maker = loose ? await whoMade(path, time) : null;
    if (maker) return store.receive({ ...photo, ...maker });
    const who = readJson<{ name?: string; job?: string }>(
      join(folder, "agent.json"),
      {},
    );
    return store.receive({
      ...photo,
      agent: who.name ?? named(basename(folder)),
      job: who.job,
      // Nobody knows who made it, so nobody is said to be at work.
      quiet: loose && !who.name,
    });
  }

  async function look(root: string) {
    const entries = await readdir(root, { withFileTypes: true }).catch(
      (error: NodeJS.ErrnoException) => {
        // Not there yet: whatever comes into it later is new.
        if (error.code === "ENOENT") seen[root] ??= Date.now();
        throw error;
      },
    );
    const folders = entries
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => join(root, entry.name));
    if (!seen[root]) return begin(root, folders);
    const fresh = await news(root, beat % 8 === 0);
    for (const folder of folders) {
      await hear(folder);
      fresh.push(...(await news(folder, true).catch(() => [])));
    }
    fresh.sort((a, b) => a.time - b.time);
    for (const { path, time } of fresh) {
      seen[path] = time;
      waiting.delete(path);
    }
    // After a long pause, or a whole archive moved in: only the last few.
    for (const one of fresh.slice(-AT_ONCE))
      await drop(one, one.folder === root).catch((error: Error) =>
        console.error(`${one.path}: ${error.message}`),
      );
    if (fresh.length) writeJson(seenFile, seen);
  }

  let stopped = false;
  let beat = 0;
  let before: string[] = [];
  const round = async () => {
    beat++;
    const { folders } = readConfig();
    for (const root of before) if (!folders.includes(root)) delete seen[root];
    before = folders;
    for (const root of folders) await look(root).catch(() => undefined);
    if (!stopped) timer = setTimeout(round, 1500);
  };
  let timer = setTimeout(round, 0);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
