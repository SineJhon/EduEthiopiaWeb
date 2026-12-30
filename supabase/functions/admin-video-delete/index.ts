import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { HttpError, requireAdminActor } from "../_shared/auth.ts";
import { deleteR2Object } from "../_shared/r2.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST" && req.method !== "DELETE") {
    return errorResponse(405, "method_not_allowed", "Method not allowed.");
  }

  try {
    const actor = await requireAdminActor(req);
    const body = (await req.json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    const url = new URL(req.url);
    const videoId = String(
      body?.videoId ?? url.searchParams.get("videoId") ?? "",
    ).trim();

    if (!videoId) {
      throw new HttpError(400, "validation_error", "videoId is required.");
    }

    const { data: existing, error: fetchError } = await actor.supabaseAdmin
      .from("videos")
      .select("id, title, r2_key, thumbnail_r2_key, status")
      .eq("id", videoId)
      .maybeSingle();

    if (fetchError) {
      throw new HttpError(503, "db_error", "Failed to load video record.");
    }
    if (!existing) {
      throw new HttpError(404, "not_found", "Video not found.");
    }

    if (existing.r2_key) {
      await deleteR2Object(existing.r2_key);
    }
    if (existing.thumbnail_r2_key) {
      await deleteR2Object(existing.thumbnail_r2_key);
    }

    const { error: deleteError } = await actor.supabaseAdmin
      .from("videos")
      .delete()
      .eq("id", videoId);

    if (deleteError) {
      throw new HttpError(
        500,
        "db_delete_failed",
        "Failed to delete video record from database.",
      );
    }

    await actor.supabaseAdmin.from("admin_audit_logs").insert({
      actor_id: actor.userId,
      action: "video.deleted",
      target_type: "video",
      target_id: videoId,
      before_context: {
        title: existing.title,
        r2_key: existing.r2_key,
        thumbnail_r2_key: existing.thumbnail_r2_key,
        status: existing.status,
      },
      after_context: null,
    });

    return jsonResponse({ deleted: true, videoId }, 200);
  } catch (err) {
    if (err instanceof HttpError) {
      return errorResponse(err.status, err.code, err.message);
    }
    return errorResponse(500, "internal_error", "Failed to delete video.");
  }
});
