import fs from "node:fs";
import { Readable } from "node:stream";
import { apiError, findShare } from "@/lib/server/shares";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const record = findShare(id);
    const stream = fs.createReadStream(record.objectPath);

    return new Response(Readable.toWeb(stream) as ReadableStream, {
      headers: {
        "Content-Type": record.mimeType,
        "Content-Length": String(record.byteSize),
        "Cache-Control": "private, max-age=0, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
