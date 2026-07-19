import "server-only";

type TurnstileResponse = {
  success: boolean;
  "error-codes"?: string[];
};

export const verifyTurnstile = async (secret: string | undefined, token: string | null, ip?: string | null) => {
  if (!secret) {
    return { ok: false, code: "turnstile_not_configured" };
  }

  if (!token) {
    return { ok: false, code: "turnstile_missing" };
  }

  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);
  if (ip) {
    body.set("remoteip", ip);
  }

  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
  });

  if (!response.ok) {
    return { ok: false, code: "turnstile_unreachable" };
  }

  const result = (await response.json()) as TurnstileResponse;
  return result.success ? { ok: true, code: "ok" } : { ok: false, code: result["error-codes"]?.[0] ?? "turnstile_failed" };
};
