#!/usr/bin/env node
import { glass, sounds } from "./sounds.ts";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { parseArgs } from "node:util";
import { noteAsk } from "./asks.ts";
import { findOrStart, SELF, stop } from "./find.ts";
import { connect } from "./mcp.ts";
import { serve } from "./serve.ts";
import { openPage, remove, setup } from "./setup.ts";
import { STATES, writeJson } from "./store.ts";
import type { Share } from "./tools.ts";
import { configFile, readConfig, watchFolder } from "./watch.ts";

const HELP = `Raining Photos

setup                      connect the agents on this computer and open the page
demo                       let a few made-up photos and tapes fall
open                       open the page, and start it if it is off
stop                       stop the page
drop <file> [message]      let a photo or tape fall
  --agent <name> --job <job>
status <message>           say what an agent is doing, without a photo
  --agent <name> --job <job> --progress <0-100> --state working|waiting|done
watch <folder>             drop every new picture or tape in <folder> or <folder>/<agent>
unwatch <folder>
agents on|off              look for running agents by the logs they keep
pictures on|off            let pictures fall that agents look at
remove                     disconnect the agents and remove the program
mcp                        for agents: talk over standard input and output
serve                      run the page here, without going to the background`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    agent: { type: "string" },
    job: { type: "string" },
    progress: { type: "string" },
    state: { type: "string" },
  },
});
const [command, what, ...words] = positionals;

async function send(path: string, share: Share) {
  const address = await findOrStart();
  const response = await fetch(`${address}/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(share),
  });
  if (!response.ok)
    throw new Error(((await response.json()) as { error: string }).error);
  return address;
}

async function demo() {
  const folder = join(dirname(SELF), "..", "demo");
  const photos = JSON.parse(
    readFileSync(join(folder, "photos.json"), "utf8"),
  ) as (Share & { picture: string })[];
  openPage(await findOrStart());
  await pause(2500);
  for (const { picture, ...share } of photos) {
    await send("photos", { ...share, image_path: join(folder, picture) });
    await pause(700);
  }
  for (const { note, ...share } of sounds)
    await send("photos", {
      ...share,
      audio_base64: glass(note).toString("base64"),
    });
}

async function watch(folder: string, on: boolean) {
  watchFolder(folder, on);
  if (on)
    console.log(
      `Every new picture or tape in ${folder} falls from now on. Better a folder of its own than all of Downloads: private pictures would fall too.`,
    );
  console.log(await findOrStart());
}

const me = {
  agent: values.agent ?? "Me",
  job: values.job,
  progress: values.progress ? Number(values.progress) : undefined,
  state: STATES.find((state) => state === values.state),
};

try {
  if (command === "setup") openPage(await setup());
  else if (command === "demo") await demo();
  else if (command === "open") openPage(await findOrStart());
  else if (command === "stop")
    console.log((await stop()) ? "Stopped." : "It was not running.");
  else if (command === "serve") await serve();
  else if (command === "mcp") await connect();
  else if (command === "remove") await remove();
  else if (command === "raining-photos-asked")
    // A hook never gets in the way of the agent, whatever happens here.
    try {
      noteAsk(readFileSync(0, "utf8"));
    } catch {
      // Then it is not shown, that is all.
    }
  else if (command === "drop" && what)
    console.log(
      await send("photos", {
        ...me,
        image_path: resolve(what),
        message: words.join(" "),
      }),
    );
  else if (command === "status" && what)
    console.log(
      await send("agents", { ...me, message: [what, ...words].join(" ") }),
    );
  else if ((command === "watch" || command === "unwatch") && what)
    await watch(resolve(what), command === "watch");
  else if (
    (command === "agents" || command === "pictures") &&
    (what === "on" || what === "off")
  ) {
    writeJson(configFile, { ...readConfig(), [command]: what === "on" });
    console.log(await findOrStart());
  } else console.log(HELP);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
