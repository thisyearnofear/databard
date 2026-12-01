import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "path";
import { requestEvidenceDir } from "@/lib/probe-request-store";

export const runtime = "nodejs";

/** Serves hash-named, canonical request-loop evidence bytes from the persistent data directory. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ filename: string }> },
) {
  const { filename } = await params;
  if (!/^[a-z0-9][a-z0-9-]*\.json$/.test(filename)) {
    return NextResponse.json({ ok: false, error: "invalid evidence filename" }, { status: 400 });
  }
  try {
    const evidencePath = path.join(requestEvidenceDir(), filename);
    const raw = await fs.readFile(evidencePath, "utf8");
    return new NextResponse(raw, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "evidence not found" }, { status: 404 });
  }
}
