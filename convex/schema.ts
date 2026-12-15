import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Public registry of verifiable findings (docs/CONVEX_REGISTRY.md).
 *
 * Insert-only record of published, dated, receipted artifacts. Convex is a
 * read replica of the public record — the file store remains the compute and
 * write authority; the receipt hash is the integrity anchor.
 */
export default defineSchema({
  findings: defineTable({
    kind: v.union(
      v.literal("edition"),
      v.literal("verdict"),
      v.literal("agent_id_receipt"),
      v.literal("league_snapshot"),
      v.literal("report"),
    ),
    slug: v.string(),
    subject: v.string(),
    title: v.string(),
    computedAt: v.number(),
    publishedAt: v.number(),
    receiptHash: v.string(),
    sourceHash: v.string(),
    payload: v.any(),
    attribution: v.optional(v.string()),
    meta: v.optional(v.any()),
  })
    .index("by_kind", ["kind"])
    .index("by_kind_slug", ["kind", "slug"])
    .index("by_subject", ["subject"])
    .index("by_published", ["publishedAt"]),
});
