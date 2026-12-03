import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:https";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TLSSocket } from "node:tls";
import { gzipSync } from "node:zlib";
import {
  ProbeTransportError,
  readProbeBody,
  requestProbeTarget,
  resolveProbeTarget,
  type ProbeTarget,
} from "../src/lib/probe-transport";
import { readReceiptBody, resolveReceiptTarget } from "../src/lib/probe-receipt-transport";

const BODY_LIMIT = 256 * 1024;
const REMOTE_PROSE = "synthetic remote prose that must never become a transport error";
type Handler = (req: IncomingMessage, res: ServerResponse) => void;
let passed = 0;

async function check(name: string, run: () => Promise<void>) {
  await run();
  passed += 1;
  console.log(`ok - ${name}`);
}

function closed(socket: Duplex): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("test connection did not close")), 1_000);
    socket.once("close", () => { clearTimeout(timer); resolve(); });
  });
}

async function main() {
  // Disposable fixture keys only. No production trust store or environment is changed.
  const directory = mkdtempSync(join(tmpdir(), "databard-probe-transport-"));
  const openssl = (...args: string[]) => execFileSync("openssl", args, {
    cwd: directory, stdio: ["ignore", "ignore", "pipe"],
    env: { ...process.env, OPENSSL_CONF: join(directory, "openssl.cnf") },
  });
  try {
    writeFileSync(join(directory, "openssl.cnf"), "[req]\ndistinguished_name=dn\n[dn]\n");
    openssl("req", "-x509", "-newkey", "rsa:2048", "-sha256", "-nodes", "-days", "1",
      "-subj", "/CN=Probe Transport Test CA", "-keyout", "ca.key", "-out", "ca.pem",
      "-addext", "basicConstraints=critical,CA:TRUE", "-addext", "keyUsage=critical,keyCertSign,cRLSign");
    openssl("req", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=probe.test",
      "-keyout", "server.key", "-out", "server.csr");
    writeFileSync(join(directory, "server.ext"), [
      "[leaf]", "subjectAltName=DNS:probe.test", "basicConstraints=critical,CA:FALSE",
      "keyUsage=critical,digitalSignature,keyEncipherment", "extendedKeyUsage=serverAuth", "",
    ].join("\n"));
    openssl("x509", "-req", "-in", "server.csr", "-CA", "ca.pem", "-CAkey", "ca.key",
      "-set_serial", "1", "-out", "server.pem", "-days", "1", "-sha256",
      "-extfile", "server.ext", "-extensions", "leaf");
    const ca = readFileSync(join(directory, "ca.pem"));
    const key = readFileSync(join(directory, "server.key"));
    const cert = readFileSync(join(directory, "server.pem"));

    async function withServer(handler: Handler, run: (fixture: {
      target: ProbeTarget; connections: () => number;
    }) => Promise<void>) {
      const server = createServer({ key, cert }, handler);
      const sockets = new Set<Duplex>();
      let connections = 0;
      server.on("connection", (socket) => {
        connections += 1;
        sockets.add(socket);
        socket.once("close", () => sockets.delete(socket));
      });
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
      });
      const port = (server.address() as AddressInfo).port;
      const endpoint = `https://probe.test:${port}/mcp?test=1`;
      // Trusted internal injection: bypass public-IP/443 validation for loopback fixtures only.
      const target: ProbeTarget = { endpoint, url: new URL(endpoint), address: "127.0.0.1", family: 4 };
      try {
        await run({ target, connections: () => connections });
      } finally {
        const stopped = new Promise<void>((resolve) => server.close(() => resolve()));
        for (const socket of sockets) socket.destroy();
        await stopped;
      }
    }

    await check("DNS pin keeps the original Host, TLS hostname, POST body and identity encoding", async () => {
      let observed: { host?: string; sni?: string; encoding?: string; body: string; path?: string; payment?: string } | undefined;
      await withServer((req, res) => {
        let body = "";
        req.on("data", (chunk) => { body += chunk.toString(); });
        req.on("end", () => {
          observed = { host: req.headers.host, sni: (req.socket as TLSSocket & { servername: string }).servername,
            encoding: req.headers["accept-encoding"], body, path: req.url, payment: req.headers["x-test-payment"] as string };
          res.setHeader("X-Fixture", "yes");
          res.end('{"ok":true}');
        });
      }, async ({ target }) => {
        const result = await requestProbeTarget(target, {
          method: "POST", body: { jsonrpc: "2.0", id: "test", method: "tools/list", params: {} }, ca,
          headers: { host: "attacker.test", "ACCEPT-ENCODING": "gzip", "Content-Length": "1",
            "Transfer-Encoding": "chunked", "X-Test-Payment": "synthetic-only" },
        });
        assert.equal(result.statusCode, 200);
        assert.equal(result.headers["x-fixture"], "yes");
        assert.equal(result.bodyText, '{"ok":true}');
        assert.ok(result.latencyMs >= 0);
        assert.deepEqual(observed, { host: target.url.host, sni: "probe.test", encoding: "identity",
          body: JSON.stringify({ jsonrpc: "2.0", id: "test", method: "tools/list", params: {} }),
          path: "/mcp?test=1", payment: "synthetic-only" });
      });
    });

    await check("untrusted certificates and wrong TLS hostnames fail closed", async () => {
      let hits = 0;
      await withServer((_req, res) => { hits += 1; res.end("unexpected"); }, async ({ target }) => {
        for (const options of [{ method: "GET" as const }, { method: "GET" as const, ca }]) {
          const url = new URL(target.url);
          if (options.ca) url.hostname = "wrong.test";
          await assert.rejects(requestProbeTarget({ ...target, url }, options), (error: unknown) => {
            assert.ok(error instanceof ProbeTransportError);
            assert.equal(error.code, "network");
            assert.equal(error.message, "Could not connect to probe endpoint");
            assert.equal(error.statusCode, 0);
            return true;
          });
        }
        assert.equal(hits, 0, "TLS validation rejects before sending any HTTP request");
      });
    });

    await check("redirects are returned immediately, destroy their stream, and never connect onward", async () => {
      let onwardHits = 0;
      await withServer((_req, res) => { onwardHits += 1; res.end("unexpected"); }, async (second) => {
        let streamClosed: Promise<void> | undefined;
        await withServer((req, res) => {
          streamClosed = closed(req.socket);
          res.writeHead(302, { Location: `https://127.0.0.1:${second.target.url.port}/destination`, "Content-Encoding": "gzip" });
          res.flushHeaders();
          res.write(REMOTE_PROSE); // Deliberately never end the redirect body.
        }, async ({ target }) => {
          const result = await requestProbeTarget(target, { method: "GET", ca, signal: AbortSignal.timeout(500) });
          assert.equal(result.statusCode, 302);
          assert.equal(result.bodyText, "");
          assert.match(result.headers.location ?? "", /destination$/);
          await streamClosed;
          assert.equal(onwardHits, 0);
          assert.equal(second.connections(), 0, "not even a TCP/TLS connection reaches the destination");
        });
      });
    });

    await check("exactly 256KiB accepted and UTF-8 split chunks decoded once", async () => {
      await withServer((_req, res) => res.end(Buffer.alloc(BODY_LIMIT, 0x61)), async ({ target }) => {
        const result = await requestProbeTarget(target, { method: "GET", ca });
        assert.equal(Buffer.byteLength(result.bodyText), BODY_LIMIT);
      });
      const encoded = Buffer.from("héllo wörld", "utf8");
      async function* split() {
        yield encoded.subarray(0, 2);
        yield encoded.subarray(2, 9);
        yield encoded.subarray(9);
      }
      assert.equal(await readProbeBody(split()), "héllo wörld");
      assert.equal(await readReceiptBody(split()), "héllo wörld");
    });

    await check("oversized streaming bodies fail with fixed errors and closed connections", async () => {
      let streamClosed: Promise<void> | undefined;
      await withServer((req, res) => {
        streamClosed = closed(req.socket);
        res.write(Buffer.alloc(BODY_LIMIT, 0x61));
        res.write(Buffer.from("b")); // One byte over the cap; the stream stays open.
      }, async ({ target }) => {
        await assert.rejects(requestProbeTarget(target, { method: "GET", ca }), (error: unknown) => {
          assert.ok(error instanceof ProbeTransportError);
          assert.equal(error.code, "body-limit");
          assert.equal(error.statusCode, 200);
          assert.equal(error.message, "Probe response exceeded the body limit");
          return true;
        });
        await streamClosed;
      });
    });

    await check("response headers are limited to 16KiB", async () => {
      await withServer((_req, res) => {
        res.setHeader("X-Oversize", "a".repeat(16 * 1024));
        res.end(REMOTE_PROSE);
      }, async ({ target }) => {
        await assert.rejects(requestProbeTarget(target, { method: "GET", ca }), (error: unknown) => {
          assert.ok(error instanceof ProbeTransportError);
          assert.equal(error.code, "header-limit");
          assert.equal(error.message, "Probe response exceeded the header limit");
          return true;
        });
      });
    });

    await check("short supplied signals abort stalled headers and close the connection", async () => {
      let streamClosed: Promise<void> | undefined;
      await withServer((req) => { streamClosed = closed(req.socket); }, async ({ target }) => {
        const start = Date.now();
        await assert.rejects(requestProbeTarget(target, { method: "GET", ca, signal: AbortSignal.timeout(100) }), (error: unknown) => {
          assert.ok(error instanceof ProbeTransportError);
          assert.equal(error.code, "timeout");
          assert.equal(error.statusCode, 0);
          return true;
        });
        assert.ok(Date.now() - start < 1_000);
        assert.ok(streamClosed, "server observed the stalled request");
        await streamClosed;
      });
    });

    await check("full-request deadline aborts continuously streaming bodies, not just idle sockets", async () => {
      let streamClosed: Promise<void> | undefined;
      let writes = 0;
      await withServer((req, res) => {
        streamClosed = closed(req.socket);
        res.writeHead(200);
        res.flushHeaders();
        res.write("a");
        const timer = setInterval(() => { writes += 1; res.write("a"); }, 10);
        res.once("close", () => clearInterval(timer));
      }, async ({ target }) => {
        const start = Date.now();
        await assert.rejects(requestProbeTarget(target, { method: "GET", ca, signal: AbortSignal.timeout(150) }), (error: unknown) => {
          assert.ok(error instanceof ProbeTransportError);
          assert.equal(error.code, "timeout");
          assert.equal(error.statusCode, 200);
          assert.ok(error.latencyMs < 100, "latency still measures headers, not the aborted body");
          return true;
        });
        assert.ok(Date.now() - start < 1_000);
        assert.ok(writes > 0);
        await streamClosed;
      });
    });

    await check("compressed content encoding is rejected and the response is destroyed", async () => {
      let streamClosed: Promise<void> | undefined;
      await withServer((req, res) => {
        streamClosed = closed(req.socket);
        res.writeHead(200, { "Content-Encoding": "gzip" });
        res.write(gzipSync(REMOTE_PROSE));
      }, async ({ target }) => {
        await assert.rejects(requestProbeTarget(target, { method: "GET", ca }), (error: unknown) => {
          assert.ok(error instanceof ProbeTransportError);
          assert.equal(error.code, "encoding");
          assert.equal(error.statusCode, 200);
          assert.equal(error.message, "Probe endpoint returned an unsupported content encoding");
          return true;
        });
        await streamClosed;
      });
    });

    await check("partial response read failures expose no remote prose and retain header metrics", async () => {
      await withServer((_req, res) => {
        res.writeHead(200, { "Content-Length": "1000" });
        res.flushHeaders();
        res.write(REMOTE_PROSE);
        const timer = setTimeout(() => res.destroy(), 20);
        res.once("close", () => clearTimeout(timer));
      }, async ({ target }) => {
        await assert.rejects(requestProbeTarget(target, { method: "GET", ca }), (error: unknown) => {
          assert.ok(error instanceof ProbeTransportError);
          assert.equal(error.code, "read");
          assert.equal(error.statusCode, 200);
          assert.equal(error.message, "Could not read probe response");
          return true;
        });
      });
      async function* broken() { yield Buffer.from(REMOTE_PROSE); throw new Error(REMOTE_PROSE); }
      await assert.rejects(readProbeBody(broken()), { message: "Could not read probe response" });
    });

    await check("non-success status codes and 402 challenge headers are preserved without payment", async () => {
      for (const statusCode of [400, 402, 503]) {
        await withServer((_req, res) => {
          res.writeHead(statusCode, { "PAYMENT-REQUIRED": "synthetic-challenge" });
          res.end(REMOTE_PROSE);
        }, async ({ target, connections }) => {
          const result = await requestProbeTarget(target, { method: "GET", ca });
          assert.equal(result.statusCode, statusCode);
          assert.equal(result.headers["payment-required"], "synthetic-challenge");
          assert.equal(connections(), 1);
        });
      }
    });

    await check("pre-aborted requests do not connect, even with a valid pinned target", async () => {
      await withServer((_req, res) => res.end("unexpected"), async ({ target, connections }) => {
        const controller = new AbortController();
        controller.abort(new Error(REMOTE_PROSE));
        await assert.rejects(requestProbeTarget(target, { method: "GET", ca, signal: controller.signal }), {
          message: "Probe request aborted",
        });
        assert.equal(connections(), 0);
      });
    });

    await check("URL guards reject HTTP, credentials, fragments, non-443 ports and local names before DNS", async () => {
      let lookups = 0;
      const resolve = async () => { lookups += 1; return [{ address: "1.1.1.1", family: 4 }]; };
      for (const endpoint of ["not a url", "http://probe.test/", "ftp://probe.test/",
        "https://user:pass@probe.test/", "https://probe.test/#fragment", "https://probe.test/#",
        "https://probe.test:8443/", "https://localhost/", "https://foo.local/", "https://foo.internal/", "https://foo.localhost./"]) {
        await assert.rejects(resolveProbeTarget(endpoint, resolve));
      }
      assert.equal(lookups, 0);
    });

    await check("private and reserved literals, mapped IPv6 and mixed DNS answers fail closed", async () => {
      let lookups = 0;
      const resolve = async () => { lookups += 1; return [{ address: "1.1.1.1", family: 4 }]; };
      for (const host of ["0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.31.1.1",
        "192.0.0.1", "192.0.2.1", "192.88.99.1", "192.168.1.1", "198.18.0.1", "198.51.100.1", "203.0.113.1",
        "224.0.0.1", "255.255.255.255", "[::]", "[::1]", "[::ffff:8.8.8.8]", "[fe80::1]", "[fc00::1]",
        "[2001:db8::1]", "[2001::1]", "[2002::1]", "[3fff::1]"]) {
        await assert.rejects(resolveProbeTarget(`https://${host}/`, resolve), /public addresses/, host);
      }
      assert.equal(lookups, 0, "literals never invoke DNS");
      for (const answers of [
        [{ address: "1.1.1.1", family: 4 }, { address: "10.0.0.5", family: 4 }],
        [{ address: "1.1.1.1", family: 4 }, { address: "::ffff:8.8.8.8", family: 6 }],
        [{ address: "1.1.1.1", family: 6 }], [{ address: "invalid", family: 4 }],
      ]) await assert.rejects(resolveProbeTarget("https://probe.test/", async () => answers), /public addresses/);
      await assert.rejects(resolveProbeTarget("https://probe.test/", async () => []), /did not resolve/);
      await assert.rejects(resolveProbeTarget("https://probe.test/", async () => { throw new Error(REMOTE_PROSE); }), {
        message: "Probe endpoint hostname did not resolve",
      });
    });

    await check("public targets pin one validated answer; root/long paths have no receipt constraints", async () => {
      const calls: string[] = [];
      const resolve = async (hostname: string) => {
        calls.push(hostname);
        return [{ address: "1.1.1.1", family: 4 }, { address: "2606:4700:4700::1111", family: 6 }];
      };
      const target = await resolveProbeTarget("https://probe.test:443/", resolve);
      assert.equal(target.address, "1.1.1.1");
      assert.equal(target.family, 4);
      assert.equal(target.url.hostname, "probe.test");
      assert.deepEqual(calls, ["probe.test"]);
      const literal = await resolveProbeTarget("https://[2606:4700:4700::1111]/", resolve);
      assert.equal(literal.family, 6);
      assert.deepEqual(calls, ["probe.test"]);
      await resolveProbeTarget(`https://probe.test/${"a".repeat(600)}`, resolve);
      await assert.rejects(resolveReceiptTarget("https://probe.test/", resolve), /MCP path/);
      await assert.rejects(resolveReceiptTarget(`https://probe.test/${"a".repeat(600)}`, resolve), /512-byte/);
    });

    await check("hanging DNS aborts promptly; pre/late aborts cannot initiate an HTTP request", async () => {
      let calls = 0;
      const start = Date.now();
      await assert.rejects(resolveProbeTarget("https://probe.test/", () => {
        calls += 1;
        return new Promise(() => {});
      }, AbortSignal.timeout(60)), { message: "Probe request timed out" });
      assert.ok(Date.now() - start < 1_000);
      assert.equal(calls, 1);
      const controller = new AbortController();
      controller.abort(new Error(REMOTE_PROSE));
      await assert.rejects(resolveProbeTarget("https://probe.test/", async () => {
        calls += 1;
        return [{ address: "1.1.1.1", family: 4 }];
      }, controller.signal), { message: "Probe request aborted" });
      assert.equal(calls, 1, "pre-aborted lookup never starts");
      await withServer((_req, res) => res.end("unexpected"), async ({ target, connections }) => {
        const late = new AbortController();
        let release: ((answers: { address: string; family: number }[]) => void) | undefined;
        const pending = resolveProbeTarget("https://probe.test/", () => new Promise((resolve) => { release = resolve; }), late.signal)
          .then(() => requestProbeTarget(target, { method: "GET", ca, signal: late.signal }));
        await Promise.resolve();
        late.abort();
        await assert.rejects(pending, { message: "Probe request aborted" });
        release?.([{ address: "1.1.1.1", family: 4 }]);
        await Promise.resolve();
        assert.equal(connections(), 0);
      });
    });

    console.log(`probe-transport: ${passed} transport checks passed (loopback HTTPS only)`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
