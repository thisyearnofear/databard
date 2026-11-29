// DataBard share — publish one saved reading as a long-lived public card
// (share.* Host API). The flow is the platform's documented one:
// files.upload_init → PUT the bytes → files.upload_finalize → share.publish.
// The record is aggregates only (no row, no member value), so the published
// card cannot leak one; the change log it carries is counts, column names
// and decision provenance.

import { buildCardHtml, cardMeta } from "./card.js";
import { unwrap } from "./session.js";

/** Human lines for the host errors the share path can surface. */
export function shareErrorMessage(e) {
  const code = e?.code ?? e?.error?.code;
  const map = {
    share_not_declared: "Sharing is not enabled for this app version.",
    share_limit_exceeded: "You already have 20 published cards — revoke one in Anna first.",
    share_quota_exceeded: "Your Anna storage is full — free some space and try again.",
    share_rate_limited: "Too many shares in a row — wait a minute and try again.",
  };
  if (map[code]) return map[code];
  if (e?.message?.includes("fetch")) return "The upload could not reach the host.";
  return null;
}

/** Upload one text file into the app's own APS object storage.
 *  upload_init returns { upload_id, put_url, headers, expires_at, r2_key } —
 *  the presigned PUT goes browser→R2 directly with the host-provided
 *  headers (verified against the real harness, 2026-11-29). */
async function uploadText(anna, path, mime, bytes) {
  const init = unwrap(
    await anna.files.upload_init({ path, content_type: mime, size: bytes.length }),
  );
  const putUrl = init?.put_url ?? init?.upload_url ?? init?.url;
  if (!putUrl) throw new Error("the host returned no upload URL");
  const put = await fetch(putUrl, {
    method: "PUT",
    headers: { ...(init?.headers ?? {}), "content-type": mime },
    body: bytes,
  });
  if (!put.ok) throw new Error(`the upload failed (${put.status})`);
  const etag = init?.etag ?? put.headers.get("etag") ?? undefined;
  unwrap(
    await anna.files.upload_finalize({ path, etag, size_bytes: bytes.length }),
  );
}

/**
 * Build the card for one saved record and publish it.
 * Returns { url, pub_id } — the public, account-free link.
 */
export async function publishCard(anna, record) {
  if (!record?.payload) throw new Error("no reading to share");
  const meta = cardMeta(record);
  const html = buildCardHtml(record, new Date(record.at ?? Date.now()).toISOString());
  const bytes = new TextEncoder().encode(html);
  const path = `cards/${record.at ?? Date.now()}/index.html`;

  await uploadText(anna, path, "text/html", bytes);
  const pub = unwrap(
    await anna.share.publish({
      paths: [path],
      entry: path,
      title: meta.title,
      description: meta.description,
    }),
  );
  return { url: pub.url, pub_id: pub.pub_id, bytes: bytes.length };
}
