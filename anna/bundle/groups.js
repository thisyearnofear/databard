// DataBard review — the resolve step. Records that share an email but
// disagree somewhere, and rows whose dates have expired, are decisions a
// person must make: this module groups them, explains why each is flagged,
// suggests a choice, and applies what the user confirmed. It NEVER sends a
// cell value anywhere: the model sees maskedReviewPayload() output (labels,
// column names, day counts and presence flags only); the change log it
// produces carries counts, column names and decision provenance, never a
// value. The rows themselves stay in this window for the whole flow.
//
// This is the answer to "resolve the issues, not just find them": the
// suggestion is a rule the user can see, the AI's pick is audited against
// the same masked facts, and nothing is merged until the user confirms.

import { normaliseEmail, emailColumnIndex } from "./repair.js";

/** A row counts as expired when its newest date is older than this. The
 *  sheet-level freshness check uses 90/180; a row-level "expired" verdict
 *  needs a stricter bar so the queue stays short on old-but-alive lists. */
export const STALE_ROW_DAYS = 365;

/** Parseable, plausible dates only — the same bar as the freshness check. */
function parseDateMs(v) {
  if (!v) return null;
  const t = new Date(v).getTime();
  return !isNaN(t) && t > 1_000_000_000_000 ? t : null;
}

/** Newest parseable date across a row's date columns, and the column index. */
function rowNewestDate(cells, dateIdx) {
  let best = null;
  let bestCol = null;
  for (const i of dateIdx) {
    const t = parseDateMs(cells[i]);
    if (t !== null && (best === null || t > best)) {
      best = t;
      bestCol = i;
    }
  }
  return { at: best, col: bestCol };
}

/**
 * Build the review queue for a sheet that is already trimmed and padded
 * (planRepair's own steps). `dateColumns` names the columns the health
 * report classified as dates — the same ones the freshness check reads.
 *
 * Items (all session-only — see maskedReviewPayload for what the model sees):
 *  - duplicate group: rows sharing a normalised email that disagree in at
 *    least one other column. `memberIdx` lists every member row index;
 *    `rows` carries at most MAX_GROUP_SHOWN masked facts with A/B/… labels.
 *  - stale row: its newest date (across the date columns) is older than
 *    STALE_ROW_DAYS.
 *
 * Exact duplicate rows (identical after normalisation) are NOT here —
 * repair.js merges those automatically; there is nothing to decide.
 */
export const MAX_GROUP_SHOWN = 4;

export function planReview(header, rows, dateColumns = []) {
  const width = header.length;
  const emailIdx = emailColumnIndex(header);
  const dateIdx = dateColumns
    .map((name) => header.findIndex((h) => h === name))
    .filter((i) => i >= 0);
  const now = Date.now();

  const items = [];

  if (emailIdx >= 0) {
    const byKey = new Map();
    rows.forEach((r, i) => {
      const key = normaliseEmail(r[emailIdx]);
      if (!key) return;
      const g = byKey.get(key);
      if (g) g.push(i);
      else byKey.set(key, [i]);
    });

    let n = 0;
    for (const indices of byKey.values()) {
      if (indices.length < 2) continue;
      const first = rows[indices[0]];
      const differingIdx = [];
      for (let c = 0; c < width; c += 1) {
        if (c === emailIdx) continue;
        if (indices.some((i) => (rows[i][c] ?? "") !== (first[c] ?? ""))) differingIdx.push(c);
      }
      if (differingIdx.length === 0) continue; // exact copies — auto-merged
      n += 1;
      const shown = indices.slice(0, MAX_GROUP_SHOWN);
      items.push({
        id: `group-${n}`,
        kind: "duplicate",
        keyColumn: header[emailIdx],
        differing: differingIdx.map((c) => header[c]),
        sameOn: width - 1 - differingIdx.length,
        memberIdx: [...indices],
        rows: shown.map((i, m) => {
          const cells = rows[i];
          const date = rowNewestDate(cells, dateIdx);
          return {
            index: i,
            label: String.fromCharCode(65 + m), // A, B, C…
            daysOld: date.at === null ? null : Math.max(0, Math.round((now - date.at) / 86_400_000)),
            dateColumn: date.col === null ? null : header[date.col],
            emptyCells: cells.reduce((a, c) => a + (c === "" ? 1 : 0), 0),
            hasValueIn: differingIdx.filter((c) => (cells[c] ?? "") !== "").map((c) => header[c]),
            missingValueIn: differingIdx.filter((c) => (cells[c] ?? "") === "").map((c) => header[c]),
          };
        }),
      });
    }
  }

  if (dateIdx.length > 0) {
    let n = 0;
    rows.forEach((cells, i) => {
      const date = rowNewestDate(cells, dateIdx);
      if (date.at === null) return;
      const daysOld = Math.max(0, Math.round((now - date.at) / 86_400_000));
      if (daysOld <= STALE_ROW_DAYS) return;
      n += 1;
      items.push({
        id: `stale-${n}`,
        kind: "stale",
        memberIdx: [i],
        row: { index: i, label: String.fromCharCode(65 + ((n - 1) % 26)) },
        daysOld,
        dateColumn: header[date.col],
      });
    });
  }

  return { items, emailIdx, dateIdx };
}

/**
 * The masked facts the model may reason over: labels, column names, day
 * counts and presence flags ONLY — no cell values, no row indexes. Groups
 * are capped (largest first) so a big sheet cannot blow the token budget;
 * `summary.groupsHeldBack` says how many, and the deterministic suggestion
 * still covers every group in the UI.
 */
export function maskedReviewPayload(review, cap = 8) {
  const groups = review.items.filter((i) => i.kind === "duplicate");
  const stale = review.items.filter((i) => i.kind === "stale");
  const shown = groups
    .slice()
    .sort((a, b) => b.memberIdx.length - a.memberIdx.length)
    .slice(0, cap);
  const extraRows = groups.reduce((n, g) => n + g.memberIdx.length - 1, 0);
  return {
    summary: {
      duplicateGroups: groups.length,
      duplicateExtraRows: extraRows,
      staleRows: stale.length,
      groupsShown: shown.length,
      groupsHeldBack: groups.length - shown.length,
    },
    groups: shown.map((g) => ({
      id: g.id,
      keyColumn: g.keyColumn,
      differingColumns: g.differing,
      sameOnOtherColumns: g.sameOn,
      rows: g.rows.map((r) => ({
        label: r.label,
        daysOld: r.daysOld,
        dateColumn: r.dateColumn,
        emptyCells: r.emptyCells,
        hasValueIn: r.hasValueIn,
        missingValueIn: r.missingValueIn,
      })),
    })),
    stale: stale.slice(0, cap).map((s) => ({
      id: s.id,
      daysOld: s.daysOld,
      dateColumn: s.dateColumn,
      rule: `newest date in this row, in "${s.dateColumn}", is older than ${STALE_ROW_DAYS} days`,
    })),
    staleHeldBack: Math.max(0, stale.length - cap),
  };
}

/** Valid choices for one item (the reading audit enforces these). */
export function choicesFor(item) {
  return item.kind === "stale" ? ["keep", "drop"] : [...item.rows.map((r) => r.label), "both"];
}

/**
 * The deterministic suggestion for one item — the rule the user can see.
 * Duplicate group: newest dated row wins; tie → fewest empty cells; tie →
 * the first row. Stale: keep — a person is never dropped automatically.
 */
export function suggest(item) {
  if (item.kind === "stale") {
    return {
      choice: "keep",
      rule: `over ${STALE_ROW_DAYS} days old in "${item.dateColumn}" is expired — never dropped automatically`,
    };
  }
  const dated = item.rows.filter((r) => r.daysOld !== null);
  if (dated.length > 0) {
    const best = dated.reduce((a, b) => (b.daysOld < a.daysOld ? b : a));
    const ties = dated.filter((r) => r.daysOld === best.daysOld);
    if (ties.length === 1) return { choice: best.label, rule: `newest "${best.dateColumn}" wins` };
    const fullest = ties.reduce((a, b) => (b.emptyCells < a.emptyCells ? b : a));
    return { choice: fullest.label, rule: `newest "${best.dateColumn}" wins, then the fuller row` };
  }
  const fullest = item.rows.reduce((a, b) => (b.emptyCells < a.emptyCells ? b : a));
  return { choice: fullest.label, rule: "the fuller row wins" };
}


/**
 * Detect decision combinations that erase every row in a duplicate group.
 * The dangerous case is cross-item: "keep A" in the group already drops the
 * other rows, while "drop" on an expired-row card for A removes the kept row
 * too. Each item is harmless in isolation; together they delete the whole
 * contact. This is computed before anything is applied. No cell values are
 * inspected or returned — only item ids, labels, column names and counts.
 */
export function decisionConflicts(review, decisions = {}) {
  const staleDrops = new Map(); // row index -> stale item
  for (const item of review.items) {
    if (item.kind !== "stale") continue;
    const choice = decisions[item.id] ?? suggest(item).choice;
    if (choice === "drop") staleDrops.set(item.row.index, item);
  }

  const conflicts = [];
  for (const group of review.items) {
    if (group.kind !== "duplicate") continue;
    const choice = decisions[group.id] ?? suggest(group).choice;
    const mergeDrops = new Set();
    if (choice !== "both") {
      const keep = group.rows.find((r) => r.label === choice) ?? group.rows[0];
      for (const i of group.memberIdx) {
        if (i !== keep.index) mergeDrops.add(i);
      }
    }
    const dropped = new Set([...mergeDrops, ...staleDrops.keys()]);
    const erasesAll = group.memberIdx.length > 0 && group.memberIdx.every((i) => dropped.has(i));
    if (!erasesAll) continue;
    const staleItemIds = group.memberIdx
      .filter((i) => staleDrops.has(i))
      .map((i) => staleDrops.get(i).id);
    conflicts.push({
      type: "erases-group",
      groupId: group.id,
      keyColumn: group.keyColumn,
      rowsInGroup: group.memberIdx.length,
      keepChoice: choice,
      staleItemIds,
      message: `This combination removes all ${group.memberIdx.length} rows in duplicate group ${group.id} on "${group.keyColumn}". Change one decision, or explicitly confirm the deletion.`,
    });
  }
  return conflicts;
}

/**
 * Row-count impact of the current decisions before anything is applied.
 * Duplicate and expired choices can overlap, so each category is counted
 * independently and the union is counted once. Counts and item metadata
 * only — never a cell value.
 */
export function decisionImpact(review, rowCount, decisions = {}) {
  const duplicateDrop = new Set();
  const staleDrop = new Set();
  for (const item of review.items) {
    const choice = decisions[item.id] ?? suggest(item).choice;
    if (item.kind === "duplicate") {
      if (choice === "both") continue;
      const keep = item.rows.find((r) => r.label === choice) ?? item.rows[0];
      for (const i of item.memberIdx) {
        if (i !== keep.index) duplicateDrop.add(i);
      }
    } else if (item.kind === "stale" && choice === "drop") {
      staleDrop.add(item.row.index);
    }
  }
  const union = new Set([...duplicateDrop, ...staleDrop]);
  const overlapRows = [...duplicateDrop].filter((i) => staleDrop.has(i)).length;
  return {
    startRows: rowCount,
    finalRows: rowCount - union.size,
    removedRows: union.size,
    duplicateDecisionRows: duplicateDrop.size,
    expiredDecisionRows: staleDrop.size,
    overlapRows,
    conflicts: decisionConflicts(review, decisions),
  };
}


/** A row-free receipt for the exact apply that just happened. Counts,
 *  decision kinds, column names, group ids and the output CSV hash only —
 *  enough to audit what occurred without storing a single member value. */
export function buildApplyReceipt(impact, applied, outputCsvSha256 = null, at = Date.now(), decisionSource = null) {
  let decisions = (applied?.changes ?? [])
    .filter((c) => typeof c?.kind === "string" && c.kind.startsWith("review-"))
    .map((c) => ({ kind: c.kind, column: c.column ?? null, count: c.count ?? null }));
  if (Array.isArray(decisionSource?.review?.items)) {
    decisions = decisionSource.review.items.map((item) => {
      const choice = decisionSource.decisions?.[item.id] ?? suggest(item).choice;
      let rowsSelectedForRemoval = 0;
      if (item.kind === "duplicate" && choice !== "both") {
        const keep = item.rows.find((r) => r.label === choice) ?? item.rows[0];
        rowsSelectedForRemoval = item.memberIdx.filter((i) => i !== keep.index).length;
      } else if (item.kind === "stale" && choice === "drop") {
        rowsSelectedForRemoval = 1;
      }
      return {
        itemId: item.id,
        kind: item.kind,
        column: item.keyColumn ?? item.dateColumn ?? null,
        choice,
        rowsSelectedForRemoval,
      };
    });
  }
  return {
    v: 1,
    at,
    startRows: impact?.startRows ?? null,
    finalRows: impact?.finalRows ?? null,
    removedRows: impact?.removedRows ?? null,
    duplicateDecisionRows: impact?.duplicateDecisionRows ?? null,
    expiredDecisionRows: impact?.expiredDecisionRows ?? null,
    overlapRows: impact?.overlapRows ?? null,
    confirmedDecisions: applied?.confirmed ?? 0,
    wholeGroupRemovals: (applied?.conflicts ?? []).map((c) => ({
      groupId: c.groupId,
      keyColumn: c.keyColumn,
      rowsInGroup: c.rowsInGroup,
    })),
    decisions,
    outputCsvSha256,
  };
}

/**
 * Apply confirmed decisions to the auto-repaired rows. `decisions` maps
 * item id → the confirmed choice ("A"/"B"/"both" for groups, "keep"/"drop"
 * for stale). The UI calls this only after the user pressed Apply, so every
 * decision was confirmed individually or accepted en masse. Returns the
 * final rows plus a per-decision change log — counts, column names and
 * provenance only, never a cell value.
 */
export function applyDecisions(review, rows, decisions, autoChanges = [], options = {}) {
  const conflicts = decisionConflicts(review, decisions);
  if (conflicts.length > 0 && !options.allowConflicts) {
    return { rows, changes: [...autoChanges], confirmed: 0, removed: 0, conflicts, blocked: true };
  }
  const drop = new Set();
  const changes = [...autoChanges];
  let confirmed = 0;

  for (const item of review.items) {
    const choice = decisions[item.id] ?? suggest(item).choice;
    // `confirmed` counts decisions the caller explicitly supplied — including
    // keep/both choices that remove no rows. Row-affecting choices remain
    // visible separately in `removed` and the per-kind change log.
    if (Object.prototype.hasOwnProperty.call(decisions, item.id)) confirmed += 1;
    if (item.kind === "duplicate") {
      if (choice === "both") continue; // two real people — nothing to merge
      const keep = item.rows.find((r) => r.label === choice) ?? item.rows[0];
      const removed = item.memberIdx.filter((i) => i !== keep.index);
      for (const i of removed) {
        drop.add(i);
      }
      if (removed.length) {
        const s = suggest(item);
        const why = choice === s.choice ? `kept ${choice} — ${s.rule}` : `you chose to keep ${choice}`;
        changes.push({
          kind: "review-duplicate",
          column: item.keyColumn,
          count: removed.length,
          text: `Merged ${removed.length} duplicate row${removed.length === 1 ? "" : "s"} on "${item.keyColumn}" — ${why}, confirmed`,
        });
      }
    } else if (item.kind === "stale" && choice === "drop") {
      drop.add(item.row.index);
      changes.push({
        kind: "review-stale",
        column: item.dateColumn,
        count: 1,
        text: `Dropped 1 row expired in "${item.dateColumn}" (over ${STALE_ROW_DAYS} days old) — you confirmed`,
      });
    }
    // "keep" leaves the row in — the expiry flag and reason live in the queue
  }

  for (const conflict of conflicts) {
    changes.push({
      kind: "review-conflict",
      column: conflict.keyColumn,
      count: conflict.rowsInGroup,
      text: `Confirmed overlap — all ${conflict.rowsInGroup} rows in a duplicate group on "${conflict.keyColumn}" were removed after explicit confirmation`,
    });
  }

  const finalRows = rows.filter((_, i) => !drop.has(i));
  return { rows: finalRows, changes, confirmed, removed: rows.length - finalRows.length, conflicts, blocked: false };
}
