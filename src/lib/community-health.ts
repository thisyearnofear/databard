/**
 * Community data health — deterministic checks for the CSV every community
 * lead has (member lists, RSVP exports, sponsor trackers). No LLM, no keys,
 * no connectors: paste rows, get a scored health report the same way the
 * schema rubric scores a warehouse.
 *
 * Built for the Expedite London community hackathon (Oct 22) as a Tier-0
 * zero-friction source; lives on as /community.
 */

export type ColumnKind = "email" | "date" | "url" | "number" | "text";

export interface ColumnReport {
  name: string;
  kind: ColumnKind;
  completeness: number; // 0-100
  distinct: number;
  samples: string[];
}

export type CheckState = "pass" | "partial" | "fail";

export interface CommunityCheck {
  id: string;
  name: string;
  state: CheckState;
  detail: string;
}

export interface CommunityReport {
  score: number;
  label: "healthy" | "at-risk" | "critical";
  rowCount: number;
  columnCount: number;
  checks: CommunityCheck[];
  columns: ColumnReport[];
  findings: string[];
  actions: string[];
  /** Counts the checks already computed — exposed so callers (e.g. the anna
   *  bundle's report payload) don't re-derive them from detail strings. */
  stats?: {
    duplicates: number;
    /** Rows with a nonblank email value, before format validation. */
    rowsWithEmail: number | null;
    /** Rows with a valid-shaped email — row-level, not distinct people. */
    validEmails: number | null;
    invalidEmails: number | null;
    /** Distinct normalised valid email addresses — the best available contact count. */
    distinctValidEmails: number | null;
    /** Row-count estimate after row-oriented duplicate collapse — candidates, never verified people. */
    uniqueMemberCandidates: number | null;
    completeness: number; // 0-100
    hasEmailColumn: boolean;
  };
}

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const URL_RE = /^https?:\/\/[^\s]+$/i;
const IDENTIFIER_HEADER_RE = /(^|[_\s-])id$|(^|[_\s-])(uuid|guid)([_\s-]|$)|^id$/i;
const CAMEL_IDENTIFIER_RE = /[a-z]Id$|Uuid$|Guid$/;

/** Lowercase, trim, and strip `mailto:` / angle brackets — the same
 *  normalisation repair uses, duplicated here because the scorer is shared. */
function normaliseEmailValue(value: string): string {
  return value.trim()
    .replace(/^mailto:/i, "")
    .replace(/^<+/, "")
    .replace(/>+$/, "")
    .trim()
    .toLowerCase();
}

/** Parse only dates in explicit, plausible formats. JavaScript's Date is
 *  deliberately permissive — it reads `M-101` as the year 101 — so member
 *  identifiers must never be allowed through the date path. */
function plausibleDateMs(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  const explicit = [
    /^\d{4}-\d{1,2}-\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/,
    /^\d{4}\/\d{1,2}\/\d{1,2}$/,
    /^\d{1,2}\/\d{1,2}\/\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/,
    /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}(?:\s+.*)?$/i,
    /^\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{4}(?:\s+.*)?$/i,
  ];
  if (!explicit.some((re) => re.test(v))) return null;
  const t = new Date(v).getTime();
  if (isNaN(t)) return null;
  const year = new Date(t).getUTCFullYear();
  return year >= 1900 && year <= 2100 ? t : null;
}

/** Minimal CSV parser: comma/semicolon/tab autodetect, quoted fields, CRLF. */
export function parseCsv(text: string): { header: string[]; rows: string[][] } {
  const sample = text.slice(0, 4000);
  const firstLine = sample.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const delim = ["\t", ";", ","].find((d) => firstLine.includes(d)) ?? ",";

  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field); field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row.map((c) => c.trim()));
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row.map((c) => c.trim()));

  const [header = [], ...data] = rows;
  return { header, rows: data };
}

function inferKind(values: string[], columnName = ""): ColumnKind {
  const nonEmpty = values.filter((v) => v !== "");
  if (nonEmpty.length === 0) return "text";
  const sample = nonEmpty.slice(0, 50);
  const ratio = (pred: (v: string) => boolean) => sample.filter(pred).length / sample.length;
  if (ratio((v) => EMAIL_RE.test(v)) >= 0.7) return "email";
  if (ratio((v) => URL_RE.test(v)) >= 0.7) return "url";
  if (IDENTIFIER_HEADER_RE.test(columnName) || CAMEL_IDENTIFIER_RE.test(columnName)) return "text";
  if (ratio((v) => !isNaN(Number(v)) && v !== "") >= 0.8) return "number";
  if (ratio((v) => plausibleDateMs(v) !== null) >= 0.7) return "date";
  return "text";
}

function latestDateMs(values: string[]): number | null {
  let max: number | null = null;
  for (const v of values) {
    if (!v) continue;
    const t = plausibleDateMs(v);
    if (t !== null && (max === null || t > max)) max = t;
  }
  return max;
}

export function analyzeCommunityData(header: string[], rows: string[][]): CommunityReport {
  const columnCount = header.length;
  const rowCount = rows.length;
  const columns: ColumnReport[] = header.map((name, i) => {
    const values = rows.map((r) => r[i] ?? "");
    const nonEmpty = values.filter((v) => v !== "");
    const kind = inferKind(values, name);
    return {
      name: name || `column_${i + 1}`,
      kind,
      completeness: rowCount > 0 ? Math.round((nonEmpty.length / rowCount) * 100) : 0,
      distinct: new Set(nonEmpty.map((v) => v.toLowerCase())).size,
      samples: [...new Set(nonEmpty)].slice(0, 3),
    };
  });

  const checks: CommunityCheck[] = [];
  const findings: string[] = [];
  const actions: string[] = [];
  let deductions = 0;

  // 1. Enough signal to work with
  if (rowCount < 3 || columnCount < 2) {
    checks.push({ id: "volume", name: "Enough data to assess", state: "fail", detail: `${rowCount} rows × ${columnCount} columns — too thin to score honestly` });
    deductions += 30;
    findings.push("The sheet is too thin to say much — 3+ rows and 2+ columns needed.");
  } else {
    checks.push({ id: "volume", name: "Enough data to assess", state: "pass", detail: `${rowCount} rows × ${columnCount} columns` });
  }

  // 2. Identity: can you tell members apart? Prefer an explicit name column;
  // `member_id` is an identifier, never a person's name.
  const lower = header.map((h) => h.toLowerCase());
  const colAt = (i: number) => (i >= 0 ? columns[i] : undefined);
  const exactNameIdx = lower.findIndex((h) => [
    "name", "full name", "full_name", "display name", "display_name",
    "contact name", "contact_name", "first name", "first_name", "first",
  ].includes(h));
  const idLike = (h: string) => /(^|[^a-z])id([^a-z]|$)/.test(h) || h.endsWith("_id");
  const nameLikeIdx = lower.findIndex((h) => /(^|[^a-z])name([^a-z]|$)/.test(h) && !idLike(h));
  const memberNameIdx = lower.findIndex((h) => /(^|[^a-z])(member|first)([^a-z]|$)/.test(h) && !idLike(h));
  const nameCol = colAt(exactNameIdx) ?? colAt(nameLikeIdx) ?? colAt(memberNameIdx);
  const emailCols = columns.filter((c) => c.kind === "email" || /e-?mail/.test(c.name.toLowerCase()));
  const hasIdentity = Boolean(nameCol) || emailCols.length > 0;
  checks.push({
    id: "identity", name: "Member identity present",
    state: hasIdentity ? "pass" : "fail",
    detail: hasIdentity ? `${nameCol ? `name column "${nameCol.name}"` : ""}${nameCol && emailCols.length ? " + " : ""}${emailCols.map((c) => `email column "${c.name}"`).join(", ")}` : "no name or email column found",
  });
  if (!hasIdentity) {
    deductions += 20;
    findings.push("No name or email column — you can't tell members apart or contact them.");
    actions.push("Add at least an email column; it unlocks contact and dedupe.");
  }

  // 3. Completeness
  const totalCells = rowCount * columnCount;
  const filled = columns.reduce((n, c) => n + Math.round((c.completeness / 100) * rowCount), 0);
  const completeness = totalCells > 0 ? Math.round((filled / totalCells) * 100) : 0;
  const worst = [...columns].sort((a, b) => a.completeness - b.completeness)[0];
  checks.push({
    id: "completeness", name: "Fields filled in",
    state: completeness >= 90 ? "pass" : completeness >= 70 ? "partial" : "fail",
    detail: `${completeness}% of cells filled${worst && worst.completeness < 70 ? ` — worst: "${worst.name}" at ${worst.completeness}%` : ""}`,
  });
  if (completeness < 90) {
    deductions += Math.min(25, Math.round((90 - completeness) * 0.8));
    findings.push(`${100 - completeness}% of the sheet is empty${worst ? ` — "${worst.name}" is the biggest hole (${worst.completeness}% full)` : ""}.`);
    if (worst) actions.push(`Backfill "${worst.name}" or drop the column — dead columns hide real gaps.`);
  }

  // 4. Duplicates (on email columns)
  let dupCount = 0;
  for (const c of emailCols) {
    const idx = columns.indexOf(c);
    const seen = new Map<string, number>();
    for (const r of rows) {
      const v = normaliseEmailValue(r[idx] ?? "");
      if (v) seen.set(v, (seen.get(v) ?? 0) + 1);
    }
    dupCount += [...seen.values()].filter((n) => n > 1).reduce((n, c2) => n + c2 - 1, 0);
  }
  // Row-oriented duplicate collapse for the member-candidate estimate. The
  // `duplicates` stat above is intentionally per-email-column evidence; a
  // person estimate must not subtract the same row twice when two email
  // columns both repeat. Rows sharing any normalised email value count as
  // duplicate candidates once, and rows with no email are never collapsed.
  let duplicateMemberRows = 0;
  if (emailCols.length > 0) {
    const seenKeys = new Set<string>();
    for (const r of rows) {
      const keys = emailCols
        .map((c) => normaliseEmailValue(r[columns.indexOf(c)] ?? ""))
        .filter((v) => v);
      if (keys.some((k) => seenKeys.has(k))) duplicateMemberRows += 1;
      for (const k of keys) seenKeys.add(k);
    }
  }
  checks.push({
    id: "duplicates", name: "No duplicate members",
    state: emailCols.length === 0 ? "partial" : dupCount === 0 ? "pass" : dupCount <= Math.max(1, rowCount * 0.05) ? "partial" : "fail",
    detail: emailCols.length === 0 ? "no email column to dedupe on" : dupCount === 0 ? "no duplicate emails" : `${dupCount} duplicate email${dupCount === 1 ? "" : "s"}`,
  });
  if (dupCount > 0) {
    deductions += Math.min(20, Math.round((dupCount / Math.max(rowCount, 1)) * 100));
    findings.push(`${dupCount} duplicate email${dupCount === 1 ? "" : "s"} — your member count is overstated.`);
    actions.push("Merge duplicates before reporting membership numbers to sponsors.");
  }

  // 5. Contactable — separate row-level format quality from distinct
  // normalised addresses. Rows are not people: duplicate rows may share one
  // reachable contact, and email syntax still does not prove deliverability.
  let rowsWithEmail: number | null = null;
  let validEmails: number | null = null;
  let invalidEmails: number | null = null;
  let distinctValidEmails: number | null = null;
  if (emailCols.length > 0) {
    const c = emailCols[0];
    const idx = columns.indexOf(c);
    const vals = rows.map((r) => r[idx] ?? "").filter((v) => v !== "");
    // Format quality is measured on the value as pasted (trimmed); repairable
    // forms such as `mailto:` are not silently counted as valid here. Distinct
    // reachability then normalises case/punctuation wrappers only after the
    // address itself has passed validation.
    const validRaw = vals.filter((v) => EMAIL_RE.test(v.trim()));
    const invalid = vals.length - validRaw.length;
    rowsWithEmail = vals.length;
    validEmails = validRaw.length;
    invalidEmails = invalid;
    distinctValidEmails = new Set(validRaw.map(normaliseEmailValue)).size;
    const validRate = vals.length > 0 ? Math.round((validRaw.length / vals.length) * 100) : 0;
    const distinctText = `${distinctValidEmails} distinct valid address${distinctValidEmails === 1 ? "" : "es"}`;
    checks.push({
      id: "contactable", name: "Emails are deliverable-shaped",
      state: validRate >= 95 ? "pass" : validRate >= 80 ? "partial" : "fail",
      detail: invalid === 0
        ? `${vals.length} rows have email; ${distinctText}`
        : `${invalid} of ${vals.length} email rows look malformed (${validRate}% valid); ${distinctText}`,
    });
    if (validRate < 95) {
      deductions += Math.min(15, Math.round((95 - validRate) * 0.75));
      findings.push(`${invalid} malformed email${invalid === 1 ? "" : "s"} — newsletters to these will bounce.`);
      actions.push("Fix or remove malformed emails before the next send.");
    }
  }

  // 6. Freshness (newest dated entry)
  const dateCols = columns.filter((c) => c.kind === "date");
  if (dateCols.length > 0) {
    let latest: number | null = null;
    let latestCol: ColumnReport | null = null;
    for (const c of dateCols) {
      const idx = columns.indexOf(c);
      const m = latestDateMs(rows.map((r) => r[idx] ?? ""));
      if (m !== null && (latest === null || m > latest)) {
        latest = m;
        latestCol = c;
      }
    }
    if (latest !== null) {
      const daysAgo = Math.round((Date.now() - latest) / 86_400_000);
      const from = latestCol ? `, from "${latestCol.name}"` : "";
      checks.push({
        id: "freshness", name: "Recently active",
        state: daysAgo <= 90 ? "pass" : daysAgo <= 180 ? "partial" : "fail",
        detail: daysAgo === 0
          ? `newest entry${from} is today`
          : `newest entry${from} is ${daysAgo} day${daysAgo === 1 ? "" : "s"} old — rule: newer than 90 days passes, older than 180 fails`,
      });
      if (daysAgo > 90) {
        deductions += daysAgo > 180 ? 20 : 10;
        findings.push(`The newest entry${from} is ${daysAgo} days old — the list may have quietly stopped being maintained.`);
        actions.push(daysAgo > 180 ? "Rebuild the capture flow: where do new members land today?" : "Check the export isn't stale — re-export from the source of truth.");
      }
    }
  } else {
    checks.push({ id: "freshness", name: "Recently active", state: "partial", detail: "no date columns found — freshness can't be measured" });
    findings.push("No date columns (joined / last attended) — you can't see whether the community is growing or stalling.");
    actions.push("Add a joined-at date; growth-over-time is the number sponsors ask for first.");
  }

  const score = Math.max(0, Math.min(100, 100 - deductions));
  const label = score >= 80 ? "healthy" : score >= 50 ? "at-risk" : "critical";
  if (actions.length === 0) actions.push("Keep this export fresh — monthly is enough.");

  return {
    score, label, rowCount, columnCount, checks, columns, findings, actions,
    stats: {
      duplicates: dupCount,
      rowsWithEmail,
      validEmails,
      invalidEmails,
      distinctValidEmails,
      uniqueMemberCandidates: emailCols.length > 0 ? Math.max(0, rowCount - duplicateMemberRows) : null,
      completeness,
      hasEmailColumn: emailCols.length > 0,
    },
  };
}

/** Demo sample — deliberately imperfect, so the report has something to say. */
export const SAMPLE_CSV = `name,email,city,joined_at,attended_last,notes
Amara Osei,amara.osei@gmail.com,London,2026-08-14,yes,
Ben Clarke,ben.clarke@outlook.com,London,2026-08-20,yes,wants to speak at next event
Chloe Tan,chloe.tan@gmail.com,London,2026-09-02,no,
Dev Patel,devpatel@,London,2026-09-05,yes,email bounced last time
Amara Osei,amara.osei@gmail.com,London,2026-09-11,yes,duplicate from the September form
Fatima Noor,fatima.noor@gmail.com,Manchester,2026-09-19,no,
George Iqbal,george.iqbal@yahoo.com,London,,yes,
Hana Suzuki,hana.suzuki@gmail.com,London,2026-10-01,yes,brings two friends usually
Ivan Petrov,ivan.petrov@gmail.com,London,2026-10-03,no,
Jade Williams,jade.williams@gmail.com,Bristol,2026-05-22,no,"moved teams, might be inactive"`.trim();

/** Demo sample — a genuinely cared-for list. */
export const SAMPLE_HEALTHY = `name,email,city,joined_at,last_seen
Ruth Adler,ruth.adler@gmail.com,London,${rel(-12)},${rel(-3)}
Sam Okafor,sam.okafor@outlook.com,London,${rel(-19)},${rel(-6)}
Priya Nair,priya.nair@gmail.com,London,${rel(-27)},${rel(-2)}
Tom Whitfield,tom.whitfield@gmail.com,London,${rel(-40)},${rel(-9)}
Lena Hoffmann,lena.hoffmann@web.de,London,${rel(-55)},${rel(-4)}
Marcus Boateng,marcus.boateng@gmail.com,London,${rel(-61)},${rel(-11)}
Sofia Reyes,sofia.reyes@gmail.com,London,${rel(-75)},${rel(-5)}
Dan Kowalski,dan.kowalski@gmail.com,London,${rel(-83)},${rel(-8)}`.trim();

/** Demo sample — a list that quietly died half a year ago. */
export const SAMPLE_STALE = `name,email,joined
P. Whitmore,pwhitmore@uni.ac.uk,${rel(-410)}
K. Adeyemi,kadeyemi92@gmail.com,${rel(-380)}
J. Lindqvist,j.lindqvist@,${rel(-350)}
R. Chowdhury,rchowdhury@uni.ac.uk,${rel(-320)}
M. Delacroix,mdelacroix@,${rel(-290)}
S. Okonkwo,sokonkwo@gmail.com,${rel(-260)}
T. Nakamura,t.nakamura@uni.ac.uk,${rel(-230)}`.trim();

function rel(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export const SAMPLES = [
  { key: "messy", name: "A messy meetup list", csv: SAMPLE_CSV, blurb: "growing, but leaking members through dupes and bad emails" },
  { key: "healthy", name: "A cared-for run club", csv: SAMPLE_HEALTHY, blurb: "recent joins, clean contacts, kept fresh" },
  { key: "stale", name: "A society list gone quiet", csv: SAMPLE_STALE, blurb: "nobody has joined in over a year" },
] as const;

/** One-line verdict for the top of a report. Deterministic, never flattering. */
export function verdictFor(r: CommunityReport): { title: string; blurb: string } {
  const dup = r.checks.find((c) => c.id === "duplicates");
  const fresh = r.checks.find((c) => c.id === "freshness");
  const contact = r.checks.find((c) => c.id === "contactable");
  // Staleness and leaky data are the stories a lead must hear, even when the
  // overall score is high — so they win over the raw score band.
  if (fresh?.state === "fail") {
    return { title: "This list has quietly stopped", blurb: "The newest entry is months old. The community may still be alive — the record of it isn't." };
  }
  if (dup?.state === "fail" || dup?.state === "partial" || contact?.state === "fail" || contact?.state === "partial") {
    return { title: "Alive, but leaking", blurb: "Members are duplicated or emails bounce. The real headcount is smaller than this sheet says." };
  }
  if (r.score >= 80) {
    return { title: "A list someone tends to", blurb: "Clean enough to act on this week — keep the habit going." };
  }
  return { title: "Held together by hope", blurb: "Too many gaps to trust for decisions. One hour of cleanup buys back a source of truth." };
}
