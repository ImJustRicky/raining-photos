import { makeApp } from "./app.ts";
import { addressFile, find, PORT } from "./find.ts";
import { findAgents } from "./found.ts";
import { openStore, writeJson } from "./store.ts";
import { watchFolders } from "./watch.ts";

/** Runs the page until it is stopped. */
export async function serve() {
  const running = await find();
  if (running) {
    console.log(`Already running: ${running}`);
    return;
  }
  const store = openStore();
  const address = await makeApp(store)
    .listen(PORT)
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "EADDRINUSE") throw error;
      // Another program has the usual port. Agents read the address from a file.
      return makeApp(store).listen(0);
    });
  writeJson(addressFile, { address, pid: process.pid });
  const { whoMade } = findAgents(store);
  watchFolders(store, whoMade);
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => {
      store.save();
      process.exit(0);
    });
  console.log(`Raining Photos: ${address}`);
}
