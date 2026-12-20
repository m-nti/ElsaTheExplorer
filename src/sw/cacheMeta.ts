/**
 * Request/response metadata adapters for the worker's cache writes. The pure
 * admission and privacy decisions live in `$lib/pwa/cachePolicy`; every worker
 * handler builds the same meta so no write path invents its own gate.
 */
import type { RequestMeta, ResponseMeta } from "$lib/pwa/cachePolicy";

export function requestMeta(request: Request): RequestMeta {
  const headers: Record<string, string> = {};
  for (const name of ["authorization", "range"]) {
    const value = request.headers.get(name);
    if (value !== null) headers[name] = value;
  }
  return {
    url: request.url,
    origin: new URL(request.url).origin,
    method: request.method,
    credentials: request.credentials,
    headers,
  };
}

export function responseMeta(response: Response): ResponseMeta {
  const length = response.headers.get("content-length");
  const parsedLength = length === null ? null : Number(length);
  return {
    status: response.status,
    type: response.type,
    contentType: response.headers.get("content-type"),
    contentLength: Number.isFinite(parsedLength) ? parsedLength : null,
    vary: response.headers.get("vary"),
    hasSetCookie: response.headers.get("set-cookie") !== null,
  };
}
