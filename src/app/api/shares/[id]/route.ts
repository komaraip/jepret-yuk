import { apiError, deleteShare } from "@/lib/server/shares";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    await deleteShare(id, token);
    return new Response(null, { status: 204 });
  } catch (error) {
    return apiError(error);
  }
}
