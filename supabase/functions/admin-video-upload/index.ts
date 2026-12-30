import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { HttpError, requireAdminActor } from "../_shared/auth.ts";
import {
  abortMultipartUpload,
  createMultipartUpload,
  presignMultipartPart,
  presignR2Url,
} from "../_shared/r2.ts";

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "application/x-mpegURL",
]);

const ALLOWED_THUMBNAIL_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const MAX_VIDEO_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB
const MAX_THUMBNAIL_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_PART_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_MULTIPART_PARTS = 500;

function extensionForMime(mime: string): string {
  switch (mime) {
    case "video/webm":
      return "webm";
    case "video/quicktime":
      return "mov";
    case "application/x-mpegURL":
      return "m3u8";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return "mp4";
  }
}

function sanitizeSegment(value: string, fallback: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || fallback;
}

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

    if (body.action === "abort_multipart") {
      const r2Key = String(body.r2Key ?? "").trim();
      const uploadId = String(body.uploadId ?? "").trim();
      if (!r2Key || !uploadId || !r2Key.startsWith("videos/")) {
        throw new HttpError(
          400,
          "validation_error",
          "Valid r2Key and uploadId are required to abort multipart upload.",
        );
      }
      await abortMultipartUpload(r2Key, uploadId);
      return jsonResponse({ aborted: true });
    }

    const existingVideoId =
      typeof body.videoId === "string" && body.videoId.trim()
        ? body.videoId.trim()
        : null;

    const uploadVideo = body.uploadVideo !== false;
    const uploadThumbnail = body.uploadThumbnail === true;

    if (!uploadVideo && !uploadThumbnail) {
      throw new HttpError(
        400,
        "validation_error",
        "At least one of uploadVideo or uploadThumbnail must be true.",
      );
    }

    let videoId = existingVideoId;
    let categorySlug = "general";
    let subjectSlug = "video";

    if (existingVideoId) {
      const { data: existing, error: fetchError } = await actor.supabaseAdmin
        .from("videos")
        .select("id, category, subject")
        .eq("id", existingVideoId)
        .maybeSingle();

      if (fetchError) {
        throw new HttpError(503, "db_error", "Failed to load video record.");
      }
      if (!existing) {
        throw new HttpError(404, "not_found", "Video record not found.");
      }
      categorySlug = sanitizeSegment(existing.category, "general");
      subjectSlug = sanitizeSegment(existing.subject, "video");
    } else {
      if (!uploadVideo) {
        throw new HttpError(
          400,
          "validation_error",
          "A new video record requires a video file upload.",
        );
      }

      const title = String(body.title ?? "").trim();
      const description = String(body.description ?? "").trim();
      const category = String(body.category ?? "").trim();
      const course = String(body.course ?? "").trim();
      const subject = String(body.subject ?? "").trim();
      const unit = String(body.unit ?? "").trim();
      const sortOrder = Number(body.sortOrder ?? 0);
      const durationSeconds = Number(body.durationSeconds ?? 0);

      if (title.length < 2 || title.length > 180) {
        throw new HttpError(
          400,
          "validation_error",
          "Title must be between 2 and 180 characters.",
        );
      }
      if (description.length > 4000) {
        throw new HttpError(
          400,
          "validation_error",
          "Description cannot exceed 4000 characters.",
        );
      }
      if (category.length < 2 || category.length > 100) {
        throw new HttpError(
          400,
          "validation_error",
          "Category must be between 2 and 100 characters.",
        );
      }
      if (subject.length < 2 || subject.length > 140) {
        throw new HttpError(
          400,
          "validation_error",
          "Subject must be between 2 and 140 characters.",
        );
      }

      const mimeType = String(body.mimeType ?? "video/mp4").trim();
      if (!ALLOWED_VIDEO_MIME_TYPES.has(mimeType)) {
        throw new HttpError(
          400,
          "validation_error",
          "Unsupported video MIME type.",
        );
      }

      const { data: inserted, error: insertError } = await actor.supabaseAdmin
        .from("videos")
        .insert({
          title,
          description,
          category,
          course,
          subject,
          unit,
          mime_type: mimeType,
          duration_seconds:
            Number.isFinite(durationSeconds) && durationSeconds >= 0
              ? Math.round(durationSeconds)
              : 0,
          sort_order: Number.isFinite(sortOrder) ? Math.round(sortOrder) : 0,
          status: "draft",
          upload_status: "pending",
          created_by: actor.userId,
          updated_by: actor.userId,
        })
        .select("id")
        .single();

      if (insertError || !inserted?.id) {
        throw new HttpError(
          400,
          "db_insert_failed",
          insertError?.message ?? "Unable to create video record.",
        );
      }

      videoId = inserted.id;
      categorySlug = sanitizeSegment(category, "general");
      subjectSlug = sanitizeSegment(subject, "video");
    }

    const responsePayload: Record<string, unknown> = {
      videoId,
    };

    const timestamp = Date.now();

    if (uploadVideo) {
      const mimeType = String(body.mimeType ?? "video/mp4").trim();
      const fileSize = Number(body.fileSize ?? 0);
      if (!ALLOWED_VIDEO_MIME_TYPES.has(mimeType)) {
        throw new HttpError(
          400,
          "validation_error",
          "Unsupported video MIME type.",
        );
      }
      if (
        !Number.isFinite(fileSize) ||
        fileSize <= 0 ||
        fileSize > MAX_VIDEO_BYTES
      ) {
        throw new HttpError(
          400,
          "validation_error",
          "Video file size must be between 1 byte and 5 GB.",
        );
      }

      const ext = extensionForMime(mimeType);
      const r2Key = `videos/${categorySlug}/${subjectSlug}/${videoId}/${timestamp}-${crypto.randomUUID()}.${ext}`;
      const useMultipart =
        body.multipart === true || fileSize > 25 * 1024 * 1024;

      if (useMultipart) {
        const requestedPartSize = Number(body.partSize ?? DEFAULT_PART_SIZE);
        const partSize = Math.max(
          5 * 1024 * 1024,
          Math.min(
            Number.isFinite(requestedPartSize)
              ? requestedPartSize
              : DEFAULT_PART_SIZE,
            100 * 1024 * 1024,
          ),
        );
        const partCount = Math.ceil(fileSize / partSize);
        if (partCount > MAX_MULTIPART_PARTS) {
          throw new HttpError(
            400,
            "validation_error",
            "Video exceeds maximum supported multipart part count.",
          );
        }

        const uploadId = await createMultipartUpload(r2Key, mimeType);
        const partUrls = await Promise.all(
          Array.from({ length: partCount }, (_, idx) =>
            presignMultipartPart(r2Key, uploadId, idx + 1, 3600).then((url) => ({
              partNumber: idx + 1,
              url,
            })),
          ),
        );

        responsePayload.uploadMode = "multipart";
        responsePayload.r2Key = r2Key;
        responsePayload.uploadId = uploadId;
        responsePayload.partSize = partSize;
        responsePayload.partUrls = partUrls;
      } else {
        const uploadUrl = await presignR2Url({
          method: "PUT",
          key: r2Key,
          expiresInSeconds: 3600,
        });
        responsePayload.uploadMode = "single";
        responsePayload.r2Key = r2Key;
        responsePayload.uploadUrl = uploadUrl;
      }
    }

    if (uploadThumbnail) {
      const thumbMime = String(body.thumbnailMimeType ?? "image/jpeg").trim();
      const thumbSize = Number(body.thumbnailSize ?? 1);
      if (!ALLOWED_THUMBNAIL_MIME_TYPES.has(thumbMime)) {
        throw new HttpError(
          400,
          "validation_error",
          "Thumbnail must be JPEG, PNG, or WebP.",
        );
      }
      if (
        !Number.isFinite(thumbSize) ||
        thumbSize <= 0 ||
        thumbSize > MAX_THUMBNAIL_BYTES
      ) {
        throw new HttpError(
          400,
          "validation_error",
          "Thumbnail size must be between 1 byte and 10 MB.",
        );
      }

      const thumbExt = extensionForMime(thumbMime);
      const thumbnailKey = `thumbnails/${categorySlug}/${subjectSlug}/${videoId}/${timestamp}-${crypto.randomUUID()}.${thumbExt}`;
      const thumbnailUploadUrl = await presignR2Url({
        method: "PUT",
        key: thumbnailKey,
        expiresInSeconds: 3600,
      });

      responsePayload.thumbnailKey = thumbnailKey;
      responsePayload.thumbnailUploadUrl = thumbnailUploadUrl;
    }

    return jsonResponse(responsePayload, 200);
  } catch (err) {
    if (err instanceof HttpError) {
      return errorResponse(err.status, err.code, err.message);
    }
    return errorResponse(
      500,
      "internal_error",
      "Failed to authorize video upload.",
    );
  }
});
