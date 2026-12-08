// DataBard compare — the "since your last check" strip. A snapshot holds
// aggregates only (scores, counts, check states, column names); no cell
// value is ever stored, so a record stays safe to keep in Anna storage.
//
// The diff is deterministic on purpose: the model decides what the numbers
// mean (the purpose verdict), not what they are.

const DAY = 86_400_000;
const RANK = { fail: 0, partial: 1, pass: 2 };
const STATE_LABEL = { pass: "passing", partial: "partial", fail: "failing" };

/** Compact, row-free view of a report for comparison. Sheet identity is
 *  explicit user intent (a private nickname), never an inference from column
 *  names — two different lists often share the same export headers. */
export function snapshotOf(payload, at = Date.now(), sheet = null) {
  return {
    at,
    sheetKey: sheet?.key ?? null,
    sheetName: sheet?.name ?? null,
    score: payload.score,
    label: payload.label,
    rows: payload.rowCount,
    columns: payload.columnCount,
    columnNames: payload.columns.map((c) => c.name),
    uniqueMemberCandidates: payload.derived?.uniqueMemberCandidates ?? payload.derived?.uniqueMembers ?? null,
    rowsWithEmail: payload.derived?.rowsWithEmail ?? null,
    validEmailRows: payload.derived?.validEmailRows ?? payload.derived?.contactable ?? null,
    distinctValidEmailContacts: payload.derived?.distinctValidEmailContacts ?? null,
    emptyCellsPercent: payload.derived?.emptyCellsPercent ?? null,
    checks: payload.checks.map((c) => ({ name: c.name, state: c.state })),
  };
}

const sameSheet = (a, b) => Boolean(
  a?.sheetKey && b?.sheetKey && a.sheetKey === b.sheetKey,
);

/**
 * Differences worth showing, newest first: score, member candidates, row-level email counts,
 * distinct contacts, empty cells, then any check that changed state. Returns null when the
 * previous snapshot is missing, malformed, unnamed, or carries a different
 * explicit sheet key — a diff across two different lists would be a lie.
 */
export function diffSnapshots(prev, next) {
  if (!prev || !next || !Number.isFinite(prev.at) || !Number.isFinite(next.at)) return null;
  if (!sameSheet(prev, next)) return null;

  const days = Math.max(0, Math.round((next.at - prev.at) / DAY));
  const entries = [];
  const add = (key, label, from, to, good) => {
    if (from === to || from == null || to == null) return;
    entries.push({ key, label, from, to, delta: to - from, good });
  };

  add("score", "Score", prev.score, next.score, next.score >= prev.score);
  add("uniqueMemberCandidates", "Unique member candidates", prev.uniqueMemberCandidates, next.uniqueMemberCandidates,
    next.uniqueMemberCandidates >= prev.uniqueMemberCandidates);
  add("rowsWithEmail", "Rows with email", prev.rowsWithEmail, next.rowsWithEmail, next.rowsWithEmail >= prev.rowsWithEmail);
  add("validEmailRows", "Well-formed email rows", prev.validEmailRows, next.validEmailRows, next.validEmailRows >= prev.validEmailRows);
  add("distinctValidEmailContacts", "Distinct email contacts", prev.distinctValidEmailContacts, next.distinctValidEmailContacts,
    next.distinctValidEmailContacts >= prev.distinctValidEmailContacts);
  add("emptyCellsPercent", "Empty cells %", prev.emptyCellsPercent, next.emptyCellsPercent,
    next.emptyCellsPercent <= prev.emptyCellsPercent);

  const before = new Map((prev.checks ?? []).map((c) => [c.name, c.state]));
  for (const c of next.checks ?? []) {
    const was = before.get(c.name);
    if (!was || was === c.state) continue;
    entries.push({
      key: `check:${c.name}`,
      label: c.name,
      from: STATE_LABEL[was] ?? was,
      to: STATE_LABEL[c.state] ?? c.state,
      delta: (RANK[c.state] ?? 0) - (RANK[was] ?? 0),
      good: (RANK[c.state] ?? 0) > (RANK[was] ?? 0),
    });
  }

  return { days, entries, changed: entries.length > 0 };
}
