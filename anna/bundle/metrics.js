// DataBard metric semantics — the single source of truth for what a count
// means. The scorer computes values; this module names their unit, scope and
// allowed plain-language phrasing so the UI, prompt, audit and comparisons
// cannot drift into row-vs-contact ambiguity.

export const METRIC_DEFINITIONS = {
  rowCount: {
    label: "Rows",
    shortLabel: "rows",
    unit: "row",
    scope: "row",
    rowLevel: true,
    definition: "Spreadsheet rows in the pasted sheet. Rows are not people.",
    phrase: (n) => `${n} row${n === 1 ? "" : "s"}`,
  },
  rowsWithEmail: {
    label: "Rows with email",
    shortLabel: "rows with email",
    unit: "row",
    scope: "row",
    rowLevel: true,
    definition: "Rows containing any nonblank value in the primary email column, before format validation.",
    phrase: (n) => `${n} row${n === 1 ? "" : "s"} with email`,
  },
  validEmailRows: {
    label: "Well-formed email rows",
    shortLabel: "well-formed email rows",
    unit: "row",
    scope: "row",
    rowLevel: true,
    definition: "Rows whose pasted value in the primary email column is well-formed. This is row-level format quality, not a person count.",
    phrase: (n) => `${n} row${n === 1 ? "" : "s"} with well-formed email`,
  },
  distinctValidEmailContacts: {
    label: "Distinct email contacts",
    shortLabel: "distinct contacts",
    unit: "contact",
    scope: "contact",
    rowLevel: false,
    definition: "Distinct normalised well-formed addresses in the primary email column after duplicate collapse. Email syntax does not prove deliverability.",
    phrase: (n) => `${n} distinct email contact${n === 1 ? "" : "s"}`,
  },
  uniqueMemberCandidates: {
    label: "Unique member candidates",
    shortLabel: "member candidates",
    unit: "candidate",
    scope: "candidate",
    rowLevel: false,
    definition: "A row-count estimate after collapsing rows that share a normalised email value. It is not a verified count of people.",
    phrase: (n) => `${n} unique member candidate${n === 1 ? "" : "s"}`,
  },
  emptyCellsPercent: {
    label: "Empty cells",
    shortLabel: "empty cells",
    unit: "percent",
    scope: "cell",
    rowLevel: false,
    definition: "Percentage of spreadsheet cells that are blank.",
    phrase: (n) => `${n}% empty cells`,
  },
};

export const METRIC_ORDER = [
  "rowCount",
  "rowsWithEmail",
  "validEmailRows",
  "distinctValidEmailContacts",
  "uniqueMemberCandidates",
  "emptyCellsPercent",
];

const isNum = (v) => Number.isFinite(v);

function entry(key, value) {
  const d = METRIC_DEFINITIONS[key];
  return {
    key,
    label: d.label,
    shortLabel: d.shortLabel,
    unit: d.unit,
    scope: d.scope,
    rowLevel: d.rowLevel,
    definition: d.definition,
    value,
    display: isNum(value) ? d.phrase(value) : null,
  };
}

/** Semantic metric entries for a scorer report. Null-valued concepts are
 *  retained for the model payload but filtered from the visible glossary. */
export function metricsForReport(report) {
  const stats = report?.stats ?? {};
  const hasEmail = Boolean(stats.hasEmailColumn);
  const values = {
    rowCount: report?.rowCount ?? null,
    rowsWithEmail: hasEmail ? stats.rowsWithEmail ?? null : null,
    validEmailRows: hasEmail ? stats.validEmails ?? null : null,
    distinctValidEmailContacts: hasEmail ? stats.distinctValidEmails ?? null : null,
    uniqueMemberCandidates: hasEmail && isNum(report?.rowCount)
      ? stats.uniqueMemberCandidates ?? report.rowCount - (stats.duplicates ?? 0)
      : null,
    emptyCellsPercent: isNum(stats.completeness) ? 100 - stats.completeness : null,
  };
  return METRIC_ORDER.map((key) => entry(key, values[key]));
}


/** Compact metric entries for the model payload. Definitions live once in
 *  metricSemantics(); visibleMetrics() rehydrates them for UI/copy use. */
export function metricsForModelPayload(report) {
  return metricsForReport(report).map(({ definition, ...m }) => m);
}

/** Compatibility view for payloads saved before `metrics` existed. */
export function metricsForPayload(payload) {
  if (Array.isArray(payload?.metrics) && payload.metrics.length) {
    return payload.metrics.map((m) => {
      if (!m || !METRIC_DEFINITIONS[m.key]) return null;
      const base = entry(m.key, m.value);
      return {
        ...base,
        ...m,
        definition: m.definition ?? base.definition,
        display: m.display ?? base.display,
      };
    }).filter(Boolean);
  }
  const d = payload?.derived ?? {};
  const values = {
    rowCount: payload?.rowCount ?? null,
    rowsWithEmail: d.rowsWithEmail ?? null,
    validEmailRows: d.validEmailRows ?? null,
    distinctValidEmailContacts: d.distinctValidEmailContacts ?? null,
    uniqueMemberCandidates: d.uniqueMemberCandidates ?? d.uniqueMembers ?? null,
    emptyCellsPercent: d.emptyCellsPercent ?? null,
  };
  return METRIC_ORDER.map((key) => entry(key, values[key]));
}

/** Compact definitions embedded in the model payload. Keeping these beside
 *  the numbers makes the exact concept part of the data contract rather than
 *  relying on prompt memory alone. */
export function metricSemantics() {
  return Object.fromEntries(METRIC_ORDER.map((key) => {
    const d = METRIC_DEFINITIONS[key];
    return [key, {
      label: d.label,
      unit: d.unit,
      scope: d.scope,
      rowLevel: d.rowLevel,
      definition: d.definition,
    }];
  }));
}

/** Rows for the deterministic visible glossary. */
export function visibleMetrics(payload) {
  return metricsForPayload(payload).filter((m) => isNum(m.value));
}
