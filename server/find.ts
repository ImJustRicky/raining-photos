import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { HOME, readJson } from "./store.ts";

/** R A I N on the keys of a phone. */
export const PORT = Number(process.env["RAINING_PHOTOS_PORT"] ?? 7246);
/** The program itself, built or not. */
export const SELF = realpathSync(process.argv[1]!);
export const addressFile = join(HOME, "running.json");

async function answers(address: string) {
  try {
    const hello = await fetch(`${address}/api/hello`, {
      signal: AbortSignal.timeout(1500),
    });
    const { app } = (await hello.json()) as { app?: string };
    return app === "raining-photos";
  } catch {
    return false;
  }
}

export async function find() {
  const { address } = readJson<{ address?: string }>(addressFile, {});
  for (const at of new Set([address, `http://localhost:${PORT}`]))
    if (at && (await answers(at))) return at;
  return null;
}

/** Finds the page that is running, or starts it. */
export async function findOrStart(start = true) {
  const running = await find();
  if (running) return running;
  if (start)
    spawn(process.execPath, [SELF, "serve"], {
      detached: true,
      stdio: "ignore",
    }).unref();
  for (let turn = 0; turn < 40; turn++) {
    await pause(200);
    const started = await find();
    if (started) return started;
  }
  throw new Error("Raining Photos did not start. Try: rain start");
}

/** Stops the page that is running, so that a newer one can take its place. */
export async function stop() {
  const address = await find();
  if (!address) return false;
  const hello = await fetch(`${address}/api/hello`);
  const { pid } = (await hello.json()) as { pid?: number };
  if (!pid) return false;
  process.kill(pid);
  for (let turn = 0; turn < 20 && (await find()); turn++) await pause(100);
  return true;
}
