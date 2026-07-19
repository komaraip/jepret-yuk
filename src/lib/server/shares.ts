import "server-only";

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { eq, lte } from "drizzle-orm";
import sharp from "sharp";
import { getServerConfig } from "./config";
import { getDatabase } from "./db";
import { shares, type ShareRecord } from "./schema";

export type ApiErrorCode =
  | "share_mode_disabled"
  | "turnstile_not_configured"
  | "turnstile_missing"
  | "turnstile_failed"
  | "turnstile_unreachable"
  | "image_missing"
  | "image_too_large"
  | "image_invalid"
  | "image_too_many_pixels"
  | "share_not_found"
  | "share_expired"
  | "delete_token_invalid";

export class ApiError extends Error {
  code: ApiErrorCode;
  status: number;

  constructor(code: ApiErrorCode, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export const apiError = (error: unknown) => {
  if (error instanceof ApiError) {
    return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  }

  return Response.json({ error: { code: "internal_error", message: "Something went wrong." } }, { status: 500 });
};

export const createToken = (bytes = 16) => crypto.randomBytes(bytes).toString("hex");

export const hashDeleteToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export const assertHostedMode = () => {
  const config = getServerConfig();
  if (config.shareMode !== "hosted") {
    throw new ApiError("share_mode_disabled", "Public sharing is disabled in local mode.", 403);
  }
  return config;
};

export const validateShareImage = async (file: File) => {
  const config = getServerConfig();
  const bytes = Buffer.from(await file.arrayBuffer());

  if (bytes.byteLength > config.maxShareBytes) {
    throw new ApiError("image_too_large", "Image is larger than the 12 MB share limit.", 413);
  }

  let image = sharp(bytes, { failOn: "error" }).rotate();
  const metadata = await image.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  const pixels = width * height;

  if (!width || !height || !metadata.format) {
    throw new ApiError("image_invalid", "The uploaded file is not a supported image.", 400);
  }

  if (pixels > 16_000_000) {
    throw new ApiError("image_too_many_pixels", "Image is larger than the 16 megapixel limit.", 413);
  }

  if (metadata.format !== "png" && metadata.format !== "jpeg") {
    throw new ApiError("image_invalid", "Only PNG and JPEG images can be shared.", 400);
  }

  const mimeType = metadata.format === "png" ? "image/png" : "image/jpeg";
  const ext = metadata.format === "png" ? "png" : "jpg";
  image = metadata.format === "png" ? image.png() : image.jpeg({ quality: 92 });

  return {
    bytes: await image.toBuffer(),
    mimeType,
    ext,
    width,
    height,
  };
};

export const createShare = async (file: File) => {
  if (!file) {
    throw new ApiError("image_missing", "Image is required.", 400);
  }

  const config = getServerConfig();
  const image = await validateShareImage(file);
  const id = createToken(16);
  const deleteToken = createToken(32);
  const now = Date.now();
  const expiresAt = now + config.ttlMs;
  const objectPath = path.join(config.sharesDir, `${id}.${image.ext}`);

  await fs.writeFile(objectPath, image.bytes, { flag: "wx" });

  const { db } = getDatabase();
  db.insert(shares)
    .values({
      id,
      objectPath,
      mimeType: image.mimeType,
      byteSize: image.bytes.byteLength,
      width: image.width,
      height: image.height,
      deleteTokenHash: hashDeleteToken(deleteToken),
      createdAt: now,
      expiresAt,
    })
    .run();

  return {
    id,
    shareUrl: `${config.appUrl.replace(/\/$/, "")}/share/${id}`,
    expiresAt: new Date(expiresAt).toISOString(),
    deleteToken,
  };
};

export const findShare = (id: string): ShareRecord => {
  const { db } = getDatabase();
  const record = db.select().from(shares).where(eq(shares.id, id)).get();
  if (!record) {
    throw new ApiError("share_not_found", "Share link was not found.", 404);
  }

  if (record.expiresAt <= Date.now()) {
    throw new ApiError("share_expired", "Share link has expired.", 410);
  }

  return record;
};

export const deleteShare = async (id: string, token: string | null) => {
  const record = findShare(id);
  if (!token || hashDeleteToken(token) !== record.deleteTokenHash) {
    throw new ApiError("delete_token_invalid", "Delete token is invalid.", 401);
  }

  await fs.rm(record.objectPath, { force: true });
  const { db } = getDatabase();
  db.delete(shares).where(eq(shares.id, id)).run();
};

export const cleanupExpiredShares = async () => {
  const { db } = getDatabase();
  const expired = db.select().from(shares).where(lte(shares.expiresAt, Date.now())).all();

  for (const record of expired) {
    await fs.rm(record.objectPath, { force: true });
    db.delete(shares).where(eq(shares.id, record.id)).run();
  }

  return expired.length;
};
