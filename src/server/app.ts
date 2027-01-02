/**
 * HTTP interface, described in openapi.yaml.
 * Only room designs and texture images can be changed; everything else is read-only.
 */
import { readFile, realpath } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, sep } from "node:path";
import { type DesignFile, designFileSchema } from "../house/schema.ts";
import { DesignFiles, type SaveResult } from "./designFiles.ts";
import { HttpError, readBody, requireContentType, send, sendJson } from "./http.ts";
import { isNotFound, loadHouse } from "./loadHouse.ts";
import { log } from "./log.ts";
import { createWallSheetsPdf } from "./pdf/wallSheetsPdf.ts";
import { isJpeg, isTextureName, saveTexture } from "./textures.ts";
import { isNotWritable } from "./writable.ts";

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
  ".woff2": "font/woff2",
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

const MAX_DESIGN_BYTES = 2_000_000;
const MAX_TEXTURE_BYTES = 10_000_000;

export function createApp(options: AppOptions): Server {
  const designFiles = new DesignFiles(options.houseDir);
  return createServer((request, response) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
    respond(options, designFiles, request, response).catch((cause) =>
      sendError(request, response, cause),
    );
  });
}

async function respond(
  options: AppOptions,
  designFiles: DesignFiles,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  // Container health checks call by IP address; the answer contains nothing private.
  if (request.url === "/health") return sendJson(response, { status: "ok" });
  rejectForeignHost(options.allowedHosts, request);

  const path = decodePath(request.url ?? "/");
  const designRoom = path.match(/^\/api\/v1\/designs\/([^/]+)$/)?.[1];
  if (designRoom !== undefined) {
    requireMethod(request, response, ["PUT"]);
    return putDesign(designFiles, designRoom, request, response);
  }
  const textureName = path.match(/^\/api\/v1\/textures\/([^/]+)$/)?.[1];
  if (textureName !== undefined) {
    requireMethod(request, response, ["PUT"]);
    return putTexture(options.houseDir, textureName, request, response);
  }

  requireMethod(request, response, ["GET", "HEAD"]);
  if (path === "/api/v1/house") return sendJson(response, await loadHouse(options.houseDir));
  if (path === "/api/v1/wall-sheets.pdf")
    return sendWallSheets(options.houseDir, request, response);
  if (path.startsWith("/files/")) {
    const file = path.slice("/files/".length);
    return sendFile(response, join(options.houseDir, "assets"), file, IMAGE_TYPES);
  }
  return sendFile(response, options.webDir, path === "/" ? "index.html" : path, PAGE_TYPES);
}

async function sendWallSheets(
  houseDir: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const query = new URLSearchParams(request.url?.split("?")[1]);
  const roomId = query.get("room") ?? undefined;
  const { house } = await loadHouse(houseDir);
  if (!house) throw new HttpError(409, "House files contain errors");
  const content = await createWallSheetsPdf(house, new Date(), roomId);
  if (!content) throw new HttpError(404, "Unknown room");
  // The id of an existing room consists of letters, digits, "-" and "_" only.
  const name = ["wandskizzen", roomId].filter(Boolean).join("-");
  response.setHeader("Content-Disposition", `attachment; filename="${name}.pdf"`);
  send(response, "application/pdf", content);
}

async function putDesign(
  designFiles: DesignFiles,
  roomId: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  rejectForeignSite(request);
  requireContentType(request, "application/json");
  const expectedRevision = request.headers["if-match"]?.replaceAll('"', "");
  if (!expectedRevision) throw new HttpError(428, "Header If-Match with the revision is required");

  const design = parseDesign(await readBody(request, MAX_DESIGN_BYTES));
  if (design.room !== roomId) throw new HttpError(400, "Room in path and content differ");
  const result = await designFiles.save(design, expectedRevision);
  if (result.status !== "saved") throw saveError(result);
  log("info", "Design saved", { room: roomId });
  sendJson(response, { revision: result.revision });
}

function parseDesign(body: Buffer): DesignFile {
  let content: unknown;
  try {
    content = JSON.parse(body.toString("utf8"));
  } catch {
    throw new HttpError(400, "Content is not valid JSON");
  }
  const result = designFileSchema.safeParse(content);
  if (!result.success) throw new HttpError(400, "Content does not match the design format");
  return result.data;
}

function saveError({ status }: Exclude<SaveResult, { status: "saved" }>): HttpError {
  switch (status) {
    case "unknown_room":
      return new HttpError(404, "Unknown room");
    case "house_invalid":
      return new HttpError(409, "House files contain errors");
    case "outdated":
      return new HttpError(412, "Design was changed in the meantime");
  }
}

async function putTexture(
  houseDir: string,
  name: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  rejectForeignSite(request);
  requireContentType(request, "image/jpeg");
  if (!isTextureName(name)) throw new HttpError(400, "File name not allowed");
  const bytes = await readBody(request, MAX_TEXTURE_BYTES);
  if (!isJpeg(bytes)) throw new HttpError(400, "Content is not a JPEG image");

  const result = await saveTexture(houseDir, name, bytes);
  if (result.status === "exists") throw new HttpError(409, "An image with this name exists");
  log("info", "Texture saved", { file: result.file });
  response.statusCode = 201;
  sendJson(response, { file: result.file });
}

function requireMethod(
  request: IncomingMessage,
  response: ServerResponse,
  allowed: string[],
): void {
  if (allowed.includes(request.method ?? "")) return;
  response.setHeader("Allow", allowed.join(", "));
  throw new HttpError(405, "Method not allowed");
}

/**
 * Protects changes against requests from other websites (CSRF). Browsers already have to ask
 * before a cross-site PUT, and this server never agrees. The header check is a second barrier.
 */
function rejectForeignSite(request: IncomingMessage): void {
  const site = request.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin") throw new HttpError(403, "Foreign website");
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

function toHttpError(cause: unknown): HttpError {
  if (cause instanceof HttpError) return cause;
  // Somebody has to correct the rights of the folder, so the page must be able to tell.
  if (isNotWritable(cause)) return new HttpError(503, "House folder is not writable");
  return new HttpError(500, "Internal server error");
}

/** Problem Details (RFC 9457). Internal causes are logged, never sent. */
function sendError(request: IncomingMessage, response: ServerResponse, cause: unknown): void {
  const { status, message: title } = toHttpError(cause);
  const isRefused = status === 403 || status === 421;
  if (isRefused) log("warn", "Request refused", { status, host: request.headers.host });
  if (status === 500 || status === 503)
    log("error", "Request failed", { url: request.url, cause: String(cause) });
  response.statusCode = status;
  // The rest of an oversized upload is not read, so this connection cannot be used again.
  if (status === 413) response.setHeader("Connection", "close");
  send(response, "application/problem+json", JSON.stringify({ title, status }));
}
