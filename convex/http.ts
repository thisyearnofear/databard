import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

const http = httpRouter();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Public agent door: GET /registry/findings?kind=&subject=&limit=
 * Same rows the site reads — Convex holds the public record, never recomputes.
 */
http.route({
  path: "/registry/findings",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind");
    const subject = url.searchParams.get("subject");
    const limit = Number(url.searchParams.get("limit") ?? "50");
    const slug = url.searchParams.get("slug");
    const allowed = ["edition", "verdict", "agent_id_receipt", "league_snapshot", "report"];
    if (kind !== null && !allowed.includes(kind)) {
      return json({ error: "invalid kind" }, 400);
    }
    if (slug !== null) {
      if (kind === null) return json({ error: "slug requires kind" }, 400);
      const finding = await ctx.runQuery(api.findings.getBySlug, {
        kind: kind as
          | "edition"
          | "verdict"
          | "agent_id_receipt"
          | "league_snapshot"
          | "report",
        slug,
      });
      return finding ? json({ finding }) : json({ error: "not found" }, 404);
    }
    const findings = await ctx.runQuery(api.findings.list, {
      kind:
        kind === null
          ? undefined
          : (kind as
              | "edition"
              | "verdict"
              | "agent_id_receipt"
              | "league_snapshot"
              | "report"),
      subject: subject ?? undefined,
      limit: Number.isFinite(limit) ? limit : 50,
    });
    return json({ findings });
  }),
});

export default http;
