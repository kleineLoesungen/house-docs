/** HTTP interface. Read-only: there is no request that changes a file. Described in openapi.yaml. */
import { readFile, realpath } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, sep } from "node:path";
import { isNotFound, loadHouse } from "./loadHouse.ts";
import { log } from "./log.ts";

export interface AppOptions {
  houseDir: string;
  /** Folder with the built web page. */
  webDir: string;
  allowedHosts: ReadonlySet<string>;
}

const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};
const PAGE_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
};

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  // House data is private: browsers and proxies must not keep copies.
  "Cache-Control": "no-store",
};

/** An error whose status may be shown to the client. */
class HttpError extends Error {
  readonly status: number;
  constructor(status: number, title: string) {
    super(title);
    this.status = status;
  }
}

export function createApp(options: AppOptions): Server {
  return createServer((request, response) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
    respond(options, request, response).catch((cause) => sendError(request, response, cause));
  });
}

async function respond(
  options: AppOptions,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  // Container health checks call by IP address; the answer contains nothing private.
  if (request.url === "/health") return send(response, "application/json", '{"status":"ok"}');
  rejectForeignHost(options.allowedHosts, request);
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    throw new HttpError(405, "Method not allowed");
  }

  const path = decodePath(request.url ?? "/");
  if (path === "/api/v1/house") {
    const loaded = await loadHouse(options.houseDir);
    return send(response, "application/json", JSON.stringify(loaded));
  }
  if (path.startsWith("/files/")) {
    const file = path.slice("/files/".length);
    return sendFile(response, join(options.houseDir, "assets"), file, IMAGE_TYPES);
  }
  return sendFile(response, options.webDir, path === "/" ? "index.html" : path, PAGE_TYPES);
}

/**
 * Blocks DNS rebinding: a foreign website could point its own domain to this server
 * and read the house data through the visitor's browser. Its Host header gives it away.
 */
function rejectForeignHost(allowedHosts: ReadonlySet<string>, request: IncomingMessage): void {
  const hostName = (request.headers.host ?? "").replace(/:\d+$/, "").toLowerCase();
  if (!allowedHosts.has(hostName)) throw new HttpError(421, "Host not allowed");
}

function decodePath(url: string): string {
  try {
    return decodeURIComponent(url.split("?")[0] ?? "/");
  } catch {
    throw new HttpError(400, "Malformed URL");
  }
}

/** Sends a file, but only of an allowed type and only from inside the folder. */
async function sendFile(
  response: ServerResponse,
  folder: string,
  file: string,
  allowedTypes: Record<string, string>,
): Promise<void> {
  const contentType = allowedTypes[extname(file).toLowerCase()];
  if (!contentType || file.includes("\0")) throw new HttpError(404, "Not found");
  try {
    // realpath resolves ".." and symbolic links before the folder is compared.
    const root = await realpath(folder);
    const path = await realpath(join(root, file));
    if (!path.startsWith(root + sep)) throw new HttpError(404, "Not found");
    send(response, contentType, await readFile(path));
  } catch (cause) {
    throw isNotFound(cause) ? new HttpError(404, "Not found") : cause;
  }
}

function send(response: ServerResponse, contentType: string, body: string | Buffer): void {
  response.setHeader("Content-Type", contentType);
  // For HEAD requests Node sends the headers and drops the body.
  response.end(body);
}

/** Problem Details (RFC 9457). Internal causes are logged, never sent. */
function sendError(request: IncomingMessage, response: ServerResponse, cause: unknown): void {
  const status = cause instanceof HttpError ? cause.status : 500;
  const title = cause instanceof HttpError ? cause.message : "Internal server error";
  if (status === 421) log("warn", "Rejected host", { host: request.headers.host });
  if (status === 500) log("error", "Request failed", { url: request.url, cause: String(cause) });
  response.statusCode = status;
  send(response, "application/problem+json", JSON.stringify({ title, status }));
}
