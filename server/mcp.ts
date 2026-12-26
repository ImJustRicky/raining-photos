import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { findOrStart } from "./find.ts";
import type { Agent, Photo } from "./store.ts";
import { makeMcp } from "./tools.ts";

/** One agent talks to this over its own pipe; the page is shared by all. */
export async function connect() {
  let address = await findOrStart().catch(() => "");

  /** Looks again each time, in case the page was closed since. */
  async function call<T>(path: string, body?: unknown) {
    address = await findOrStart();
    const response = await fetch(`${address}/api/${path}`, {
      ...(body
        ? {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    const value = (await response.json()) as T & { error?: string };
    if (!response.ok) throw new Error(value.error ?? "That did not work.");
    return value;
  }

  await makeMcp({
    share: (share) => call<Photo>("photos", share),
    report: (status) => call<Agent>("agents", status),
    list: () => call<Photo[]>("photos"),
    address: () => address,
  }).connect(new StdioServerTransport());
}
