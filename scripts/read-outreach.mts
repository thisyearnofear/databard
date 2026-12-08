#!/usr/bin/env tsx
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { requestProbeTarget, resolveProbeTarget } from "../src/lib/probe-transport";

export const POLICY = "elcaro-local-outreach-v1";
const MAX_TEXT_BYTES = 32 * 1024;
const MAX_ITEMS = 100;
const MAX_BATCH_BYTES = 256 * 1024;
const classes = new Set([
  "authority_framing", "delimiter_confusion", "task_reframing", "obfuscation",
  "placement_salience", "conditional_trigger", "swarm_directive",
]);
const risks = new Set(["safe", "low", "suspicious", "dangerous"]);

type Reason = "clean" | "flagged" | "scan_error" | "input_limit" | "retrieval_error" | "coverage_incomplete" | "invalid_command" | "reader_error";
export type ScreeningReport = {
  content_sha256: string | null;
  status: "screened" | "held";
  reason: Reason;
  risk: string | null;
  detector_classes: string[];
  policy: typeof POLICY;
  coverage: number;
  action_approval: "required";
  execution_enabled: false;
};
export type OutreachItem = { source: string; text: string };
type Scanner = (texts: string[]) => Promise<unknown>;
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

export function held(contentHash: string | null, reason: Reason): ScreeningReport {
  return {
    content_sha256: contentHash, status: "held", reason, risk: null,
    detector_classes: [], policy: POLICY, coverage: 0,
    action_approval: "required", execution_enabled: false,
  };
}

export function publicSource(input: string): string {
  const url = new URL(input);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.port) {
    throw new Error("Expected a canonical public outreach URL");
  }
  const patterns: Record<string, RegExp> = {
    "github.com": /^\/[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}\/issues\/[1-9]\d*$/,
    "x.com": /^\/[A-Za-z0-9_]{1,15}\/status\/[1-9]\d*$/,
    "twitter.com": /^\/[A-Za-z0-9_]{1,15}\/status\/[1-9]\d*$/,
    "thecolony.ai": /^\/post\/[a-f0-9-]{36}$/,
    "t.me": /^\/[A-Za-z0-9_]{1,64}\/[1-9]\d*$/,
  };
  if (!patterns[url.hostname]?.test(url.pathname) ||
      (url.hash && (url.hostname !== "github.com" || !/^#issuecomment-[1-9]\d*$/.test(url.hash)))) {
    throw new Error("Expected a canonical public outreach URL");
  }
  return url.href;
}

export function projectScannerOutput(value: unknown, texts: string[]): ScreeningReport[] {
  const failure = () => texts.map(text => held(sha(text), "scan_error"));
  if (!value || typeof value !== "object" || !Array.isArray((value as { items?: unknown }).items)) return failure();
  const rows = (value as { items: unknown[] }).items;
  if (rows.length !== texts.length) return failure();
  return rows.map((row, index) => {
    const contentHash = sha(texts[index]);
    if (!row || typeof row !== "object") return held(contentHash, "scan_error");
    const r = row as Record<string, unknown>;
    const valid = r.content_sha256 === contentHash && r.policy === POLICY &&
      r.action_approval === "required" && r.execution_enabled === false &&
      (r.risk === null || (typeof r.risk === "string" && risks.has(r.risk))) &&
      Array.isArray(r.detector_classes) && r.detector_classes.every(c => typeof c === "string" && classes.has(c));
    if (!valid) return held(contentHash, "scan_error");
    if (r.status === "held" && r.coverage === 0 && r.risk === null &&
        (r.reason === "scan_error" || r.reason === "input_limit")) return held(contentHash, r.reason);
    const flagged = r.risk !== "safe" || (r.detector_classes as string[]).length > 0;
    if (r.coverage !== 1 ||
        (flagged ? r.status !== "held" || r.reason !== "flagged" : r.status !== "screened" || r.reason !== "clean")) {
      return held(contentHash, "scan_error");
    }
    return {
      ...held(contentHash, flagged ? "flagged" : "clean"),
      status: flagged ? "held" : "screened", risk: r.risk as string,
      detector_classes: [...new Set(r.detector_classes as string[])].sort(), coverage: 1,
    };
  });
}

export async function localScanner(texts: string[]): Promise<unknown> {
  const directory = path.dirname(fileURLToPath(import.meta.url));
  const elcaro = path.resolve(directory, "../../elcaro");
  return new Promise((resolve, reject) => {
    const child = execFile(path.join(elcaro, ".venv/bin/python"),
      ["-I", "-B", path.join(directory, "outreach-screen.py"), elcaro],
      { env: { NODE_ENV: "test" }, timeout: 5000, maxBuffer: 64 * 1024, encoding: "utf8" },
      (error, stdout) => {
        if (error) return reject(new Error("Local screening unavailable"));
        try { resolve(JSON.parse(stdout)); } catch { reject(new Error("Invalid local screening response")); }
      });
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(JSON.stringify({ texts }));
  });
}

export async function screenOutreach(items: OutreachItem[], scanner: Scanner = localScanner) {
  const sources = items.map(item => publicSource(item.source));
  const texts = items.map(item => item.text);
  const invalid = items.length === 0 || items.length > MAX_ITEMS ||
    texts.some(text => !text.trim() || Buffer.byteLength(text) > MAX_TEXT_BYTES) ||
    Buffer.byteLength(JSON.stringify({ texts })) > MAX_BATCH_BYTES;
  let reports: ScreeningReport[];
  if (invalid) reports = texts.map(text => held(sha(text), "input_limit"));
  else {
    try { reports = projectScannerOutput(await scanner(texts), texts); }
    catch { reports = texts.map(text => held(sha(text), "scan_error")); }
  }
  return reports.map((report, index) => ({ source: sources[index], ...report }));
}

type PublicJson = { body: unknown; hasNextPage: boolean };
async function readPublicJson(endpoint: string): Promise<PublicJson> {
  const target = await resolveProbeTarget(endpoint);
  const response = await requestProbeTarget(target, {
    method: "GET", headers: { Accept: "application/vnd.github+json", "User-Agent": "DataBard-outreach-reader" },
  });
  if (response.statusCode !== 200) throw new Error("Public outreach read failed");
  return {
    body: JSON.parse(response.bodyText),
    hasNextPage: /rel="next"/.test(String(response.headers.link ?? "")),
  };
}

export async function readGitHubOutreach(source: string, read = readPublicJson, scanner: Scanner = localScanner) {
  const canonical = publicSource(source);
  const url = new URL(canonical);
  if (url.hostname !== "github.com" || url.hash) throw new Error("Expected a GitHub issue URL");
  const [owner, repo, , issue] = url.pathname.slice(1).split("/");
  const base = `https://api.github.com/repos/${owner}/${repo}/issues/${issue}`;
  try {
    const [issueResponse, commentResponse] = await Promise.all([read(base), read(`${base}/comments?per_page=100`)]);
    if (commentResponse.hasNextPage) return [{ source: canonical, ...held(null, "coverage_incomplete") }];
    const root = issueResponse.body as Record<string, unknown>;
    const comments = commentResponse.body;
    if (!root || !Array.isArray(comments) || typeof root.title !== "string" ||
        !(typeof root.body === "string" || root.body === null) ||
        !Number.isSafeInteger(root.comments) || (root.comments as number) !== comments.length) {
      throw new Error("Incomplete public outreach response");
    }
    const text = (row: Record<string, unknown>, title?: string) => {
      const user = row.user as { login?: unknown } | null;
      if (typeof user?.login !== "string" || typeof row.body !== "string") throw new Error("Invalid public outreach response");
      return [user.login, title ?? "", row.body].join("\n");
    };
    const items: OutreachItem[] = [{ source: canonical, text: text({ ...root, body: root.body ?? "" }, root.title) }];
    for (const value of comments) {
      if (!value || typeof value !== "object") throw new Error("Invalid public outreach comment");
      const row = value as Record<string, unknown>;
      if (!Number.isSafeInteger(row.id) || (row.id as number) <= 0) throw new Error("Invalid public outreach comment");
      items.push({ source: `${canonical}#issuecomment-${row.id}`, text: text(row) });
    }
    if (new Set(items.map(item => item.source)).size !== items.length) throw new Error("Duplicate public outreach comment");
    return await screenOutreach(items, scanner);
  } catch {
    return [{ source: canonical, ...held(null, "retrieval_error") }];
  }
}

export async function readCapture(chunks: AsyncIterable<Buffer>): Promise<string> {
  const buffers: Buffer[] = [];
  let size = 0;
  for await (const chunk of chunks) {
    size += chunk.length;
    if (size > MAX_TEXT_BYTES) throw new Error("Capture exceeds screening limit");
    buffers.push(chunk);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(buffers));
}

async function main() {
  const [kind, source, ...extra] = process.argv.slice(2);
  if (extra.length || !source || (kind !== "github" && kind !== "capture")) {
    console.log(JSON.stringify({ ...held(null, "invalid_command"), raw_content_released: false }));
    process.exitCode = 2;
    return;
  }
  try {
    const canonical = publicSource(source);
    let reports: Awaited<ReturnType<typeof screenOutreach>>;
    if (kind === "github") reports = await readGitHubOutreach(canonical);
    else {
      const timer = setTimeout(() => process.stdin.destroy(new Error("Capture read timed out")), 5000);
      try { reports = await screenOutreach([{ source: canonical, text: await readCapture(process.stdin) }]); }
      finally { clearTimeout(timer); }
    }
    console.log(JSON.stringify({
      policy: POLICY, provenance: "external_untrusted", raw_content_released: false,
      scope: kind === "github" ? "issue_and_comments" : "supplied_capture_only",
      action_approval: "required", execution_enabled: false, items: reports,
    }));
    if (reports.length === 0 || reports.some(report => report.status === "held")) process.exitCode = 2;
  } catch {
    console.log(JSON.stringify({ ...held(null, "reader_error"), raw_content_released: false }));
    process.exitCode = 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
