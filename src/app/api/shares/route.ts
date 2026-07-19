import { headers } from "next/headers";
import { apiError, assertHostedMode, createShare } from "@/lib/server/shares";
import { verifyTurnstile } from "@/lib/server/turnstile";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const config = assertHostedMode();
    const form = await request.formData();
    const image = form.get("image");
    const turnstileToken = form.get("turnstileToken");

    if (!(image instanceof File)) {
      return Response.json({ error: { code: "image_missing", message: "Image is required." } }, { status: 400 });
    }

    const headerList = await headers();
    const verification = await verifyTurnstile(
      config.turnstileSecret,
      typeof turnstileToken === "string" ? turnstileToken : null,
      headerList.get("cf-connecting-ip") ?? headerList.get("x-forwarded-for"),
    );

    if (!verification.ok) {
      return Response.json(
        { error: { code: verification.code, message: "Human verification failed." } },
        { status: verification.code === "turnstile_not_configured" ? 500 : 403 },
      );
    }

    return Response.json(await createShare(image), { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
