// In-memory fake host for node tests — mirrors the SDK call shapes:
// storage.get → {value, exists}, storage.set → {etag}, storage.list →
// {items:[{key}], next_cursor}, web.search → {results:[…]}, llm.complete →
// {content:{text}, stopReason, usage}, files.*/share.* → the documented
// upload_init → PUT → finalize → publish flow (bytes kept in memory).

export function fakeAnna({ search, llm } = {}) {
  const store = new Map();
  const files = new Map(); // path → { bytes, finalized }
  const pubs = [];
  const calls = { search: [], llm: [], set: [], get: [], files: [], share: [] };

  const anna = {
    store,
    calls,
    files: {
      store: files,
      upload_init: async (args) => {
        calls.files.push({ method: "upload_init", args });
        const path = String(args?.path ?? "");
        const token = `put-${files.size}`;
        files.set(token, { path, bytes: "", finalized: false, mime: args?.content_type });
        return { put_url: `mem://${token}`, upload_id: token, headers: {}, etag: null };
      },
      upload_finalize: async (args) => {
        calls.files.push({ method: "upload_finalize", args });
        const entry = [...files.values()].find((f) => f.path === args?.path);
        if (!entry) throw new Error(`no upload for ${args?.path}`);
        entry.finalized = true;
        return { ok: true };
      },
    },
    share: {
      publish: async (args) => {
        calls.share.push({ method: "publish", args });
        const entry = args?.paths?.[0];
        const file = [...files.values()].find((f) => f.path === entry && f.finalized);
        if (!file) throw new Error(`publish before finalize: ${entry}`);
        const pub = {
          pub_id: `pub-${pubs.length + 1}`,
          url: `https://shares.anna.page/s/fake-${pubs.length + 1}/`,
          version: 1,
          entry,
          title: args.title,
          html: file.bytes,
          file_count: 1,
          status: "active",
        };
        pubs.push(pub);
        return pub;
      },
      list: async () => ({ items: pubs.map(({ html, ...p }) => p) }),
      revoke: async ({ pub_id }) => ({ pub_id, status: "revoked" }),
    },
    storage: {
      get: async ({ key }) => {
        calls.get.push(key);
        return {
          value: store.has(key) ? store.get(key) : null,
          exists: store.has(key),
          etag: null,
        };
      },
      set: async ({ key, value }) => {
        calls.set.push(key);
        store.set(key, value);
        return { etag: "fake-etag" };
      },
      list: async ({ prefix } = {}) => ({
        items: [...store.keys()]
          .filter((k) => !prefix || k.startsWith(prefix))
          .map((key) => ({ key })),
        next_cursor: null,
      }),
    },
    web: {
      search: async (args) => {
        calls.search.push(args);
        return search ? search(args) : { results: [] };
      },
    },
    llm: {
      complete: async (req) => {
        calls.llm.push(req);
        return llm ? llm(req) : { content: { type: "text", text: "{}" }, stopReason: "endTurn" };
      },
    },
    window: { set_title: async () => ({}) },
    entryPayload: null,
    on: () => {},
  };
  return anna;
}

/**
 * fakeAnna + fetch: lets publishCard's real PUT reach the in-memory store.
 * Wire with `fakeAnnaWithFetch()` before calling bundle/share.js.
 */
export function wireFakeFetch(anna) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    const token = u.replace(/^mem:\/\//, "");
    if (u.startsWith("mem://")) {
      const entry = anna.files.store.get(token);
      if (opts?.method !== "PUT") return new Response("bad method", { status: 405 });
      const body = opts?.body;
      entry.bytes = typeof body === "string"
        ? body
        : new TextDecoder().decode(body ?? new Uint8Array());
      return new Response("", { status: 200, headers: { etag: "fake-etag" } });
    }
    if (originalFetch) return originalFetch(url, opts);
    throw new Error(`unexpected fetch: ${u}`);
  };
  return () => { globalThis.fetch = originalFetch; };
}
