import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import {
  HttpError,
  hasApprovedEntitlement,
  requireAuthenticatedActor,
} from "../_shared/auth.ts";
import { presignR2Url } from "../_shared/r2.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST" && req.method !== "GET") {
    return errorResponse(405, "method_not_allowed", "Method not allowed.");
  }

  try {
    const actor = await requireAuthenticatedActor(req);
    const url = new URL(req.url);
    const body =
      req.method === "POST"
        ? ((await req.json().catch(() => null)) as
            | Record<string, unknown>
            | null)
        : null;

    const videoId = String(
      body?.videoId ?? url.searchParams.get("videoId") ?? "",
    ).trim();
    const kind = String(
      body?.kind ?? url.searchParams.get("kind") ?? "video",
    ).trim();

    if (!videoId) {
      throw new HttpError(400, "validation_error", "videoId is required.");
    }
    if (kind !== "video" && kind !== "thumbnail") {
      throw new HttpError(
        400,
        "validation_error",
        "kind must be 'video' or 'thumbnail'.",
      );
    }

    const { data: video, error: videoError } = await actor.supabaseAdmin
      .from("videos")
      .select(
        "id, title, r2_key, thumbnail_r2_key, mime_type, file_size, duration_seconds, status, upload_status",
      )
      .eq("id", videoId)
      .maybeSingle();

    if (videoError) {
      throw new HttpError(503, "db_error", "Unable to load video metadata.");
    }
    if (!video) {
      throw new HttpError(404, "not_found", "Video not found.");
    }

    const isAdmin = actor.role === "admin";
    const isPublished =
      video.status === "published" &&
      video.upload_status === "ready" &&
      Boolean(video.r2_key);

    if (!isAdmin && !isPublished) {
      throw new HttpError(
        404,
        "not_found",
        "This video is not available.",
      );
    }

    if (kind === "thumbnail") {
      if (!video.thumbnail_r2_key) {
        throw new HttpError(
          404,
          "thumbnail_not_found",
          "Thumbnail is not available for this video.",
        );
      }
      const expiresIn = 3600;
      const signedUrl = await presignR2Url({
        method: "GET",
        key: video.thumbnail_r2_key,
        expiresInSeconds: expiresIn,
      });
      return jsonResponse({
        url: signedUrl,
        expiresIn,
        kind: "thumbnail",
      });
    }

    // Streaming video requires approved entitlement for students
    const entitled = await hasApprovedEntitlement(
      actor.supabaseAdmin,
      actor.userId,
      actor.role,
    );
    if (!entitled) {
      throw new HttpError(
        403,
        "entitlement_required",
        "An approved EduEthiopia subscription is required to watch this video.",
      );
    }

    if (!video.r2_key) {
      throw new HttpError(
        404,
        "video_file_missing",
        "Video file is not yet available.",
      );
    }

    const expiresIn = 900; // 15 minutes short-lived streaming URL
    const signedUrl = await presignR2Url({
      method: "GET",
      key: video.r2_key,
      expiresInSeconds: expiresIn,
      contentType: video.mime_type || "video/mp4",
    });

    return jsonResponse({
      url: signedUrl,
      expiresIn,
      kind: "video",
      mimeType: video.mime_type,
      fileSize: video.file_size,
      durationSeconds: video.duration_seconds,
      supportsRange: true,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return errorResponse(err.status, err.code, err.message);
    }
    return errorResponse(
      500,
      "internal_error",
      "Failed to generate video playback URL.",
    );
  }
});
