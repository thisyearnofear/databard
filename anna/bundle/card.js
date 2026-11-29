// DataBard share card — a self-contained public page for one saved reading.
// The card is the receipt, not the data: it renders what the record already
// holds (score, checks, the reading, the change log — aggregates, column
// names and counts), and a record NEVER holds a row, so the card cannot
// leak one either. Everything is inlined — one HTML file, system fonts, no
// scripts, no network — because the platform share host is a dumb static
// host that never renders or fetches for you.

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const STATE_LABEL = { pass: "PASS", partial: "PARTIAL", fail: "FAIL" };

/** Shared by the <title> and the share.publish metadata. */
export function cardMeta(record) {
  const p = record?.payload ?? {};
  const title = `DataBard health report — ${p.score}/100 (${p.label})`;
  const purpose = record?.purpose ? ` · checked for ${record.purpose}` : "";
  return {
    title,
    description: `${p.rowCount} rows × ${p.columnCount} columns${purpose} — a DataBard data-health reading.`,
  };
}

/** The full public card. Pure: (record, isoDate) → HTML string. */
export function buildCardHtml(record, isoDate = new Date().toISOString()) {
  const p = record?.payload ?? {};
  const reading = record?.reading ?? null;
  const meta = cardMeta(record);
  const scoreClass = p.score >= 80 ? "good" : p.score >= 50 ? "warn" : "bad";

  const checks = (p.checks ?? [])
    .map(
      (c) => `<li class="check ${c.state}"><span class="state">${STATE_LABEL[c.state] ?? c.state}</span>
<span class="name">${esc(c.name)}</span><span class="detail">${esc(c.detail)}</span></li>`,
    )
    .join("");

  const readingBlock = reading
    ? `
  <section class="reading">
    <p class="kicker">The reading</p>
    <p class="headline">${esc(reading.headline)}</p>
    ${reading.verdict ? `<p class="verdict">${esc(reading.verdict)}</p>` : ""}
    <p class="claim"><span>What you can say:</span> ${esc(reading.claim)}</p>
    <p class="risk"><span>What goes wrong as-is:</span> ${esc(reading.risk)}</p>
  </section>`
    : `
  <section class="reading">
    <p class="kicker">The reading</p>
    <p class="headline">${esc(p.verdict)}</p>
  </section>`;

  const priorityBlock = reading?.priority?.length
    ? `<section><p class="kicker">Fix in this order</p><ol class="steps">${reading.priority
        .map((s) => `<li><code>${esc(s.check)}</code> ${esc(s.why)}</li>`)
        .join("")}</ol></section>`
    : "";

  const columnsBlock = p.columns?.length
    ? `<section><p class="kicker">Columns (${p.columns.length})</p><ul class="cols">${p.columns
        .map(
          (c) =>
            `<li><span class="col">${esc(c.name)}</span><span class="meter"><i style="width:${Math.max(
              0,
              Math.min(100, c.completeness),
            )}%"></i></span><span class="pct">${c.completeness}%</span></li>`,
        )
        .join("")}</ul></section>`
    : "";

  const changes = record?.repair?.changes?.length
    ? `<section><p class="kicker">What changed (confirmed)</p><ul class="changes">${record.repair.changes
        .map((c) => `<li>${esc(c.text)}</li>`)
        .join("")}</ul></section>`
    : "";

  const since = record?.sinceLast;
  const sinceBlock = since
    ? `<section><p class="kicker">Since the previous check</p>${
        since.changed
          ? `<ul class="changes">${since.entries
              .map((e) => `<li>${esc(e.label)}: ${esc(String(e.from))} → ${esc(String(e.to))}</li>`)
              .join("")}</ul>`
          : `<p class="muted">Same sheet — nothing moved.</p>`
      }</section>`
    : "";

  const purpose = record?.purpose ? ` · checked for ${esc(record.purpose)}` : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)}</title>
<style>
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body {
  margin: 0; padding: 32px 20px 40px;
  background: #150f20; color: #f0eaf7;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 15px; line-height: 1.55;
}
.wrap { max-width: 620px; margin: 0 auto; }
.kicker {
  font-family: ui-monospace, "SFMono-Regular", Menlo, monospace;
  font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase;
  color: #a394bb; margin: 26px 0 8px;
}
header { border-bottom: 1px solid #372a4d; padding-bottom: 18px; }
header .brand {
  font-family: ui-monospace, "SFMono-Regular", Menlo, monospace;
  font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #a394bb;
}
.score-row { display: flex; align-items: baseline; gap: 14px; margin-top: 14px; }
.score {
  font-family: "Space Grotesk", system-ui, sans-serif;
  font-size: 64px; line-height: 1; letter-spacing: -0.02em;
}
.score.good { color: #5bf58c; } .score.warn { color: #f5c842; } .score.bad { color: #f55b5b; }
.score-label { color: #a394bb; }
p { margin: 8px 0; }
.headline {
  font-family: "Space Grotesk", system-ui, sans-serif;
  font-size: 21px; line-height: 1.3; margin: 4px 0 10px;
}
.verdict { color: #c4b5fd; margin: 6px 0; padding-left: 12px; border-left: 2px solid #c4b5fd; }
.claim span, .risk span {
  font-family: ui-monospace, Menlo, monospace; font-size: 11px;
  letter-spacing: 0.14em; text-transform: uppercase; color: #a394bb;
}
.risk { color: #f0eaf7; }
ul { list-style: none; margin: 8px 0; padding: 0; }
.check { display: flex; gap: 10px; padding: 7px 0; border-bottom: 1px dashed #372a4d; align-items: baseline; }
.check .state {
  font-family: ui-monospace, Menlo, monospace; font-size: 10px; letter-spacing: 0.1em;
  padding: 1px 6px; border: 1px solid; border-radius: 3px; flex: none; width: 64px; text-align: center;
}
.check.pass .state { color: #5bf58c; border-color: #2c6e42; }
.check.partial .state { color: #f5c842; border-color: #8a7326; }
.check.fail .state { color: #f55b5b; border-color: #8a3636; }
.check .name { font-weight: 600; flex: none; }
.check .detail { color: #a394bb; }
.steps { padding-left: 20px; list-style: decimal; }
.steps li { margin-bottom: 6px; }
.steps code {
  font-family: ui-monospace, Menlo, monospace; font-size: 12px;
  padding: 1px 6px; border: 1px solid #372a4d; border-radius: 3px; color: #c4b5fd;
}
.cols li { display: flex; gap: 10px; align-items: center; padding: 4px 0; }
.cols .col { flex: none; width: 38%; font-family: ui-monospace, Menlo, monospace; font-size: 12px; }
.cols .meter { flex: 1; height: 6px; background: #201830; border: 1px solid #372a4d; }
.cols .meter i { display: block; height: 100%; background: #8b5cf6; }
.cols .pct { flex: none; font-family: ui-monospace, Menlo, monospace; font-size: 11px; color: #a394bb; }
.changes li { padding: 4px 0 4px 16px; position: relative; color: #d8cfe6; }
.changes li::before { content: "+"; position: absolute; left: 0; color: #8b5cf6; font-family: ui-monospace, Menlo, monospace; }
.muted { color: #a394bb; }
footer {
  margin-top: 34px; padding-top: 14px; border-top: 1px solid #372a4d;
  font-size: 12px; color: #a394bb;
}
footer a { color: #c4b5fd; }
@media (max-width: 480px) { .score { font-size: 48px; } .cols .col { width: 44%; } }
</style>
</head>
<body>
<div class="wrap">
<header>
  <p class="brand">DataBard · data health</p>
  <div class="score-row">
    <span class="score ${scoreClass}">${esc(p.score)}</span>
    <span class="score-label">${esc(p.label)} · ${esc(p.rowCount)} rows × ${esc(p.columnCount)} columns${purpose}</span>
  </div>
</header>
${readingBlock}
<section>
  <p class="kicker">Checks</p>
  <ul class="checks">${checks}</ul>
</section>
${priorityBlock}
${columnsBlock}
${changes}
${sinceBlock}
<footer>
  Checked ${esc(isoDate.slice(0, 10))} with DataBard — the AI data analyst that reads your data estate. This card carries the score, the checks and the change log — never a row of the underlying sheet.
</footer>
</div>
</body>
</html>`;
}
