import path from "node:path";

export type ShareMode = "local" | "hosted";

const parseInteger = (value: string | undefined, fallback: number) => {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const getServerConfig = () => {
  const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  const ttlHours = parseInteger(process.env.SHARE_TTL_HOURS, 168);

  return {
    appUrl: process.env.APP_URL ?? "http://localhost:3000",
    shareMode: (process.env.SHARE_MODE === "hosted" ? "hosted" : "local") as ShareMode,
    dataDir,
    dbPath: path.join(dataDir, "jepretyuk.sqlite"),
    sharesDir: path.join(dataDir, "shares"),
    ttlHours,
    ttlMs: ttlHours * 60 * 60 * 1000,
    maxShareBytes: parseInteger(process.env.MAX_SHARE_BYTES, 12_582_912),
    turnstileSecret: process.env.TURNSTILE_SECRET_KEY,
  };
};
