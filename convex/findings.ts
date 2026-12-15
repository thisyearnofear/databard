import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const findingKind = v.union(
  v.literal("edition"),
  v.literal("verdict"),
  v.literal("agent_id_receipt"),
  v.literal("league_snapshot"),
  v.literal("report"),
);

const MAX_LIMIT = 100;

/** Public read: list findings, optionally filtered by kind/subject. */
export const list = query({
  args: {
    kind: v.optional(findingKind),
    subject: v.optional(v.string()),
    limit: v.optional(v.number()),
    withPayload: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 50, 1), MAX_LIMIT);
    let q;
    if (args.kind !== undefined && args.subject !== undefined) {
      q = ctx.db
        .query("findings")
        .withIndex("by_subject", (iq) => iq.eq("subject", args.subject!))
        .filter((iq) => iq.eq(iq.field("kind"), args.kind!));
    } else if (args.kind !== undefined) {
      q = ctx.db
        .query("findings")
        .withIndex("by_kind", (iq) => iq.eq("kind", args.kind!));
    } else if (args.subject !== undefined) {
      q = ctx.db
        .query("findings")
        .withIndex("by_subject", (iq) => iq.eq("subject", args.subject!));
    } else {
      q = ctx.db.query("findings");
    }
    const rows = await q.order("desc").take(limit);
    return rows.map((r) => ({
      _id: r._id,
      kind: r.kind,
      slug: r.slug,
      subject: r.subject,
      title: r.title,
      computedAt: r.computedAt,
      publishedAt: r.publishedAt,
      receiptHash: r.receiptHash,
      sourceHash: r.sourceHash,
      attribution: r.attribution,
      meta: r.meta,
      ...(args.withPayload ? { payload: r.payload } : {}),
    }));
  },
});

/** Public read: one finding by kind + slug. */
export const getBySlug = query({
  args: { kind: findingKind, slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("findings")
      .withIndex("by_kind_slug", (iq) =>
        iq.eq("kind", args.kind).eq("slug", args.slug),
      )
      .unique();
  },
});

/**
 * Guarded ingest: the Next.js publish paths dual-write here after the file
 * store write succeeds. Requires INGEST_SECRET (set via `npx convex env set`);
 * fails closed when unset. Idempotent on (kind, slug) — republishes patch
 * in place rather than duplicating.
 */
export const ingest = mutation({
  args: {
    ingestKey: v.string(),
    kind: findingKind,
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
  },
  handler: async (ctx, args) => {
    const secret = process.env.INGEST_SECRET;
    if (!secret || args.ingestKey !== secret) {
      throw new Error("unauthorized");
    }
    const { ingestKey: _k, ...fields } = args;
    const existing = await ctx.db
      .query("findings")
      .withIndex("by_kind_slug", (iq) =>
        iq.eq("kind", fields.kind).eq("slug", fields.slug),
      )
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, fields);
      return existing._id;
    }
    return await ctx.db.insert("findings", fields);
  },
});

/** Guarded delete for ops/takedown. Same INGEST_SECRET gate as ingest. */
export const remove = mutation({
  args: {
    ingestKey: v.string(),
    kind: findingKind,
    slug: v.string(),
  },
  handler: async (ctx, args) => {
    const secret = process.env.INGEST_SECRET;
    if (!secret || args.ingestKey !== secret) {
      throw new Error("unauthorized");
    }
    const existing = await ctx.db
      .query("findings")
      .withIndex("by_kind_slug", (iq) =>
        iq.eq("kind", args.kind).eq("slug", args.slug),
      )
      .unique();
    if (existing) await ctx.db.delete(existing._id);
    return existing !== null;
  },
});
