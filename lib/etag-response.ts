import "server-only";
import { createHash } from "node:crypto";

/**
 * JSON response with an ETag over the body (minus `generated_at`). When the client
 * already holds the same data (If-None-Match matches), sends an empty 304 instead,
 * so an unchanged dashboard refresh costs a few bytes, not the whole payload.
 */
export function jsonWithEtag(request: Request, body: object): Response {
  const stable = JSON.stringify({ ...body, generated_at: undefined }); // undefined keys are dropped
  const etag = `"${createHash("sha1").update(stable).digest("base64url")}"`;
  const headers = { "Cache-Control": "no-store", ETag: etag };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return Response.json(body, { headers });
}
