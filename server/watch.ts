import { readdir, readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { HOME, readJson, writeJson, type Status, type Store } from "./store.ts";

type Config = {
  folders: string[];
  /** Look for running agents by their logs. */
  agents?: boolean;
  /** Let pictures fall that agents look at. */
  pictures?: boolean;
};

export const configFile = join(HOME, "config.json");
const seenFile = join(HOME, "seen.json");
const PICTURE = /\.(png|jpe?g|webp|gif|avif)$/i;

export const readConfig = () =>
  ({
    folders: [],
    ...readJson<Partial<Config>>(configFile, {}),
  }) as Config;

const named = (folder: string) => {
  const words = folder.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/**
 * For agents that cannot connect. One folder per agent, a picture in it, and a
 * line about it in a .txt file with the same name.
 */
export function watchFolders(store: Store) {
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

  async function look(root: string) {
    const fresh: { path: string; folder: string; time: number }[] = [];
    for (const folder of await readdir(root, { withFileTypes: true })) {
      if (!folder.isDirectory() || folder.name.startsWith(".")) continue;
      const inside = join(root, folder.name);
      await hear(inside);
      for (const name of await readdir(inside)) {
        if (!PICTURE.test(name) || name.startsWith(".")) continue;
        const path = join(inside, name);
        const { mtimeMs, size } = await stat(path);
        if (seen[path] === mtimeMs) continue;
        // Wait until the file has stopped growing and its line had time to come.
        const state = `${mtimeMs} ${size}`;
        if (waiting.get(path) === state)
          fresh.push({ path, folder: inside, time: mtimeMs });
        else waiting.set(path, state);
      }
    }
    for (const { path, folder, time } of fresh.sort(
      (a, b) => a.time - b.time,
    )) {
      seen[path] = time;
      waiting.delete(path);
      const who = readJson<{ name?: string; job?: string }>(
        join(folder, "agent.json"),
        {},
      );
      const line = path.replace(PICTURE, ".txt");
      try {
        store.add({
          agent: who.name ?? named(basename(folder)),
          job: who.job,
          message: await readFile(line, "utf8").catch(() => ""),
          image: await readFile(path),
          at: time,
        });
      } catch (error) {
        console.error(`${path}: ${(error as Error).message}`);
      }
    }
    if (fresh.length) writeJson(seenFile, seen);
  }

  const round = async () => {
    for (const root of readConfig().folders)
      await look(root).catch(() => undefined);
    timer = setTimeout(round, 1500);
  };
  let timer = setTimeout(round, 0);
  return () => clearTimeout(timer);
}
