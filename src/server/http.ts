/** Small helpers for requests and answers. */
import type { IncomingMessage, ServerResponse } from "node:http";

/** An error whose status and title may be shown to the client. */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, title: string) {
    super(title);
    this.status = status;
  }
}

export function send(response: ServerResponse, contentType: string, body: string | Buffer): void {
  response.setHeader("Content-Type", contentType);
  // For HEAD requests Node sends the headers and drops the body.
  response.end(body);
}

export function sendJson(response: ServerResponse, value: unknown): void {
  send(response, "application/json", JSON.stringify(value));
}

/** @throws HttpError 413 as soon as the limit is exceeded, without reading the rest */
export async function readBody(request: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new HttpError(413, "Content too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** @throws HttpError 415 if the body is of another type */
export function requireContentType(request: IncomingMessage, expected: string): void {
  const contentType = request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== expected) throw new HttpError(415, `Content-Type must be ${expected}`);
}
