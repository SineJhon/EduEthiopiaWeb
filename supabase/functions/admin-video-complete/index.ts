import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { HttpError, requireAdminActor } from "../_shared/auth.ts";
import {
  completeMultipartUpload,
  deleteR2Object,
  headR2Object,
} from "../_shared/r2.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return errorResponse(405, "method_not_allowed", "Method not allowed.");
  }

  try {
    const actor = await requireAdminActor(req);
    const body = (await req.json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    if (!body) {
      throw new HttpError(400, "invalid_body", "JSON request body is required.");
    }

    const videoId = String(body.videoId ?? "").trim();
    if (!videoId) {
      throw new HttpError(400, "validation_error", "videoId is required.");
    }

    const { data: existing, error: fetchError } = await actor.supabaseAdmin
      .from("videos")
      .select(
        "id, title, r2_key, thumbnail_r2_key, status, upload_status, file_size, duration_seconds, mime_type",
      )
      .eq("id", videoId)
      .maybeSingle();

    if (fetchError) {
      throw new HttpError(503, "db_error", "Failed to load video record.");
    }
    if (!existing) {
      throw new HttpError(404, "not_found", "Video record not found.");
    }

    const newR2Key =
      typeof body.r2Key === "string" && body.r2Key.trim()
        ? body.r2Key.trim()
        : null;
    const newThumbnailKey =
      typeof body.thumbnailR2Key === "string" && body.thumbnailR2Key.trim()
        ? body.thumbnailR2Key.trim()
        : null;
    const uploadId =
      typeof body.uploadId === "string" && body.uploadId.trim()
        ? body.uploadId.trim()
        : null;

    if (!newR2Key && !newThumbnailKey) {
      throw new HttpError(
        400,
        "validation_error",
        "At least one of r2Key or thumbnailR2Key must be provided.",
      );
    }

    if (
      newR2Key &&
      (!newR2Key.startsWith("videos/") || !newR2Key.includes(`/${videoId}/`))
    ) {
      throw new HttpError(
        400,
        "validation_error",
        "Invalid r2Key for the specified videoId.",
      );
    }

    if (
      newThumbnailKey &&
      (!newThumbnailKey.startsWith("thumbnails/") ||
        !newThumbnailKey.includes(`/${videoId}/`))
    ) {
      throw new HttpError(
        400,
        "validation_error",
        "Invalid thumbnailR2Key for the specified videoId.",
      );
    }

    let verifiedSize = existing.file_size;
    let verifiedMime = existing.mime_type;

    if (newR2Key) {
      if (uploadId) {
        const rawParts = Array.isArray(body.parts) ? body.parts : [];
        if (rawParts.length === 0) {
          throw new HttpError(
            400,
            "validation_error",
            "Multipart parts list is required to complete multipart upload.",
          );
        }
        const parts = rawParts.map((p) => {
          const item = p as Record<string, unknown>;
          return {
            partNumber: Number(item.partNumber),
            etag: String(item.etag ?? "").trim(),
          };
        });
        if (
          parts.some(
            (p) => !Number.isInteger(p.partNumber) || p.partNumber < 1 || !p.etag,
          )
        ) {
          throw new HttpError(
            400,
            "validation_error",
            "Each multipart part must include a valid partNumber and etag.",
          );
        }
        await completeMultipartUpload(newR2Key, uploadId, parts);
      }

      const head = await headR2Object(newR2Key);
      if (!head.exists || head.contentLength <= 0) {
        throw new HttpError(
          400,
          "upload_incomplete",
          "Uploaded video object was not found in R2 storage.",
        );
      }
      verifiedSize = head.contentLength;
      if (typeof body.mimeType === "string" && body.mimeType.trim()) {
        verifiedMime = body.mimeType.trim();
      }
    }

    if (newThumbnailKey) {
      const thumbHead = await headR2Object(newThumbnailKey);
      if (!thumbHead.exists || thumbHead.contentLength <= 0) {
        throw new HttpError(
          400,
          "upload_incomplete",
          "Uploaded thumbnail object was not found in R2 storage.",
        );
      }
    }

    const durationSeconds =
      typeof body.durationSeconds === "number" &&
      Number.isFinite(body.durationSeconds) &&
      body.durationSeconds >= 0
        ? Math.round(body.durationSeconds)
        : existing.duration_seconds;

    const shouldPublish = body.publish === true;
    const nextStatus = shouldPublish ? "published" : existing.status;

    const updatePayload: Record<string, unknown> = {
      updated_by: actor.userId,
      duration_seconds: durationSeconds,
    };

    if (newR2Key) {
      updatePayload.r2_key = newR2Key;
      updatePayload.file_size = verifiedSize;
      updatePayload.mime_type = verifiedMime;
      updatePayload.upload_status = "ready";
      updatePayload.status = nextStatus;
    } else if (shouldPublish && existing.upload_status === "ready") {
      updatePayload.status = "published";
    }

    if (newThumbnailKey) {
      updatePayload.thumbnail_r2_key = newThumbnailKey;
    }

    const { data: updated, error: updateError } = await actor.supabaseAdmin
      .from("videos")
      .update(updatePayload)
      .eq("id", videoId)
      .select("*")
      .single();

    if (updateError || !updated) {
      throw new HttpError(
        400,
        "db_update_failed",
        updateError?.message ?? "Failed to update video record.",
      );
    }

    // Safely clean up replaced R2 objects after DB update succeeds
    if (newR2Key && existing.r2_key && existing.r2_key !== newR2Key) {
      await deleteR2Object(existing.r2_key).catch(() => {});
    }
    if (
      newThumbnailKey &&
      existing.thumbnail_r2_key &&
      existing.thumbnail_r2_key !== newThumbnailKey
    ) {
      await deleteR2Object(existing.thumbnail_r2_key).catch(() => {});
    }

    await actor.supabaseAdmin.from("admin_audit_logs").insert({
      actor_id: actor.userId,
      action: existing.r2_key && newR2Key
        ? "video.replaced"
        : "video.upload_completed",
      target_type: "video",
      target_id: videoId,
      before_context: {
        r2_key: existing.r2_key,
        thumbnail_r2_key: existing.thumbnail_r2_key,
        status: existing.status,
      },
      after_context: {
        r2_key: updated.r2_key,
        thumbnail_r2_key: updated.thumbnail_r2_key,
        status: updated.status,
        file_size: updated.file_size,
      },
    });

    return jsonResponse({ video: updated }, 200);
  } catch (err) {
    if (err instanceof HttpError) {
      return errorResponse(err.status, err.code, err.message);
    }
    return errorResponse(
      500,
      "internal_error",
      "Failed to finalize video upload.",
    );
  }
});
