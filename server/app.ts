import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createReadStream, existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { basename, extname, join, normalize, sep } from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { TYPES, type Kind } from "./kind.ts";
import { writeJson, type Status, type Store } from "./store.ts";
import { configFile, folderFor, readConfig, watchFolder } from "./watch.ts";
import { imageOf, makeMcp, type Share } from "./tools.ts";

/** Next to the built program, or in `dist` while working on it. */
const DIST = [
  join(import.meta.dirname, "page"),
  join(import.meta.dirname, "..", "dist", "page"),
].find((path) => existsSync(path))!;
const PAGE: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".glb": "model/gltf-binary",
};
/** Sent packed, and packed only once. */
const PACKED = [".html", ".js", ".css", ".svg", ".glb"];
const packed = new Map<string, Buffer>();
const pack = promisify(gzip);
const LONGEST_BODY = 36 * 1024 * 1024;

const isHere = (host: string | undefined) =>
  /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host ?? "");

/** Only this computer gets in, and no other website can write through a browser. */
function mayEnter({ headers }: IncomingMessage) {
  if (!isHere(headers.host)) return false;
  if (!headers.origin) return true;
  return URL.canParse(headers.origin) && isHere(new URL(headers.origin).host);
}

function send(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(value));
}

async function bodyOf(request: IncomingMessage) {
  if (!request.headers["content-type"]?.startsWith("application/json"))
    throw new Error("Send JSON.");
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > LONGEST_BODY) throw new Error("That is too large.");
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8")) as unknown;
}

async function sendFile(
  response: ServerResponse,
  path: string,
  type: string,
  keep: boolean,
  request?: IncomingMessage,
) {
  const { size } = await stat(path);
  let start = 0,
    end = size - 1;
  const range = request?.headers.range;
  response.setHeader("Accept-Ranges", "bytes");
  if (range) {
    const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
    start = parts?.[1]
      ? Number(parts[1])
      : Math.max(0, size - Number(parts?.[2]));
    if (parts?.[1] && parts[2]) end = Math.min(end, Number(parts[2]));
    if (
      !parts ||
      start > end ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end)
    ) {
      response.writeHead(416, { "Content-Range": "bytes */" + size });
      response.end();
      return;
    }
    response.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  response.writeHead(range ? 206 : 200, {
    "content-type": type,
    "content-length": end - start + 1,
    "x-content-type-options": "nosniff",
    "cache-control": keep ? "max-age=31536000, immutable" : "no-cache",
  });
  if (request?.method === "HEAD") return response.end();
  const stream = createReadStream(path, { start, end });
  response.once("close", () => stream.destroy());
  stream.on("error", () => response.destroy()).pipe(response);
}

/** A file of the page itself. The models are a third smaller this way. */
async function sendPage(
  response: ServerResponse,
  path: string,
  type: string,
  keep: boolean,
  request: IncomingMessage,
) {
  const packs =
    PACKED.includes(extname(path)) &&
    /\bgzip\b/.test(String(request.headers["accept-encoding"] ?? ""));
  const { size, mtimeMs } = await stat(path);
  const tag = `"${size.toString(36)}-${Math.round(mtimeMs).toString(36)}"`;
  response.setHeader("etag", tag);
  response.setHeader("vary", "accept-encoding");
  if (request.headers["if-none-match"] === tag) {
    response.writeHead(304);
    return response.end();
  }
  if (!packs || request.headers.range)
    return sendFile(response, path, type, keep, request);
  let body = packed.get(tag + path);
  if (!body) {
    body = await pack(await readFile(path));
    packed.set(tag + path, body);
  }
  response.writeHead(200, {
    "content-type": type,
    "content-encoding": "gzip",
    "content-length": body.length,
    "x-content-type-options": "nosniff",
    "cache-control": keep ? "max-age=31536000, immutable" : "no-cache",
  });
  response.end(request.method === "HEAD" ? undefined : body);
}

export function makeApp(store: Store) {
  let address = "";

  const share = async (share: Share) =>
    store.receive({
      ...share,
      at: undefined,
      fileName: basename(share.audio_path || share.image_path || ""),
      image: await imageOf(share),
    });

  function events(request: IncomingMessage, response: ServerResponse) {
    response.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
    });
    response.write("retry: 1500\n\n");
    const stop = store.listen((news) =>
      response.write(`data: ${JSON.stringify(news)}\n\n`),
    );
    const beat = setInterval(() => response.write(": still here\n\n"), 20_000);
    request.on("close", () => {
      clearInterval(beat);
      stop();
    });
  }

  async function mcp(request: IncomingMessage, response: ServerResponse) {
    if (request.method !== "POST")
      return send(response, 405, { error: "Use POST." });
    const server = makeMcp({
      share,
      report: async (status) => store.report(status),
      list: async () => store.all(),
      address: () => address,
    });
    const transport = new StreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    response.on("close", () => void server.close());
    await server.connect(
      transport as unknown as Parameters<typeof server.connect>[0],
    );
    await transport.handleRequest(request, response, await bodyOf(request));
  }

  async function answer(request: IncomingMessage, response: ServerResponse) {
    if (!mayEnter(request)) return send(response, 403, { error: "Not here." });
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (pathname === "/mcp") return mcp(request, response);
    if (pathname === "/api/hello")
      return send(response, 200, {
        app: "raining-photos",
        page: address,
        pid: process.pid,
        mcp: `${address}/mcp`,
      });
    if (pathname === "/api/events") return events(request, response);
    if (pathname === "/api/album") return send(response, 200, store.album());
    if (pathname === "/api/folders") {
      if (request.method === "POST") {
        const { folder, on } = (await bodyOf(request)) as {
          folder?: unknown;
          on?: unknown;
        };
        if (typeof folder !== "string" || typeof on !== "boolean")
          throw new Error("Say which folder.");
        watchFolder(on ? await folderFor(folder) : folder, on);
      }
      return send(response, 200, readConfig().folders);
    }
    if (pathname === "/api/photos") {
      if (request.method === "GET") return send(response, 200, store.all());
      if (request.method !== "POST")
        return send(response, 405, { error: "Use GET or POST." });
      return send(response, 201, await share((await bodyOf(request)) as Share));
    }
    if (pathname === "/api/agents") {
      if (request.method === "GET") return send(response, 200, store.agents());
      if (request.method !== "POST")
        return send(response, 405, { error: "Use GET or POST." });
      const { agent, job, message, progress, state } = (await bodyOf(
        request,
      )) as Status;
      return send(
        response,
        200,
        store.report({ agent, job, message, progress, state }),
      );
    }
    if (pathname === "/api/settings") {
      if (request.method === "POST") {
        const { pictures } = (await bodyOf(request)) as { pictures?: unknown };
        if (typeof pictures !== "boolean") throw new Error("Say yes or no.");
        writeJson(configFile, { ...readConfig(), pictures });
      }
      return send(response, 200, { pictures: readConfig().pictures !== false });
    }
    if (pathname.startsWith("/api/photos/") && request.method === "DELETE") {
      store.putAway(pathname.slice("/api/photos/".length));
      return send(response, 200, {});
    }
    if (pathname === "/api/clear" && request.method === "POST") {
      store.putAway();
      return send(response, 200, {});
    }
    if (pathname === "/api/back" && request.method === "POST") {
      store.bringBack();
      return send(response, 200, {});
    }
    const media = /^\/api\/(pictures|covers)\/([^/]+)$/.exec(pathname);
    if (media) {
      const path = store.picture(media[2]!, media[1] === "covers");
      if (!path) return send(response, 404, { error: "That photo is gone." });
      const type = TYPES[extname(path).slice(1) as Kind];
      return sendFile(response, path, type, true, request);
    }
    const path = normalize(
      join(
        DIST,
        pathname === "/" ? "index.html" : decodeURIComponent(pathname),
      ),
    );
    const type = PAGE[extname(path)];
    if (!path.startsWith(DIST + sep) || !type)
      return send(response, 404, { error: "Nothing here." });
    const keep = pathname.startsWith("/assets/");
    return sendPage(response, path, type, keep, request);
  }

  const server = createServer((request, response) => {
    answer(request, response).catch((error: NodeJS.ErrnoException) => {
      if (response.headersSent) return response.destroy();
      const missing = error.code === "ENOENT";
      send(response, missing ? 404 : 400, {
        error: missing ? "That file does not exist." : error.message,
      });
    });
  });

  return {
    listen: (port: number) =>
      new Promise<string>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => {
          const at = server.address();
          address = `http://localhost:${typeof at === "object" ? at?.port : port}`;
          resolve(address);
        });
      }),
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}
