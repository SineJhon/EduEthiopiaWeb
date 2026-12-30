"use client";

import { createClient } from "@/lib/supabase/client";

export interface UploadProgressState {
  phase: "authorizing" | "uploading" | "finalizing";
  percent: number;
  uploadedBytes: number;
  totalBytes: number;
}

async function getAccessToken(): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error("Your administrator session has expired. Please sign in again.");
  }
  return data.session.access_token;
}

function edgeFunctionUrl(name: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured.");
  }
  return `${baseUrl}/functions/v1/${name}`;
}

export async function callVideoEdgeFunction<T>(
  name: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const token = await getAccessToken();
  const apikey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    "";

  const response = await fetch(edgeFunctionUrl(name), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(apikey ? { apikey } : {}),
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const errObj = data.error as Record<string, unknown> | undefined;
    throw new Error(
      String(errObj?.message ?? `Edge Function ${name} failed (${response.status}).`),
    );
  }
  return data as T;
}

export function extractVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration)
        ? Math.round(video.duration)
        : 0;
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    video.src = url;
  });
}

function uploadBlobWithProgress(
  url: string,
  blob: Blob,
  contentType: string,
  onProgress: (loaded: number) => void,
  signal?: AbortSignal,
): Promise<{ etag: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    if (contentType) {
      xhr.setRequestHeader("Content-Type", contentType);
    }

    const onAbort = () => xhr.abort();
    if (signal) {
      if (signal.aborted) {
        reject(new Error("Upload cancelled."));
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        const etag =
          xhr.getResponseHeader("ETag") ??
          xhr.getResponseHeader("etag") ??
          "";
        resolve({ etag });
      } else {
        reject(
          new Error(
            `Storage upload failed with HTTP ${xhr.status}. Check R2 CORS policy if this persists.`,
          ),
        );
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(
        new Error(
          "Network error while uploading to Cloudflare R2. Verify connection and R2 CORS configuration.",
        ),
      );
    };

    xhr.onabort = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("Upload cancelled."));
    };

    xhr.send(blob);
  });
}

export async function uploadVideoToR2(options: {
  videoId?: string;
  title?: string;
  description?: string;
  category?: string;
  course?: string;
  subject?: string;
  unit?: string;
  sortOrder?: number;
  durationSeconds?: number;
  videoFile?: File | null;
  thumbnailFile?: File | null;
  publish?: boolean;
  onProgress?: (state: UploadProgressState) => void;
  signal?: AbortSignal;
}) {
  const { videoFile, thumbnailFile, onProgress, signal } = options;
  if (!videoFile && !thumbnailFile) {
    throw new Error("Select a video file or thumbnail image to upload.");
  }

  const totalBytes = (videoFile?.size ?? 0) + (thumbnailFile?.size ?? 0);
  onProgress?.({
    phase: "authorizing",
    percent: 0,
    uploadedBytes: 0,
    totalBytes,
  });

  const initPayload: Record<string, unknown> = {
    videoId: options.videoId,
    title: options.title,
    description: options.description,
    category: options.category,
    course: options.course,
    subject: options.subject,
    unit: options.unit,
    sortOrder: options.sortOrder ?? 0,
    durationSeconds: options.durationSeconds ?? 0,
    uploadVideo: Boolean(videoFile),
    uploadThumbnail: Boolean(thumbnailFile),
  };

  if (videoFile) {
    initPayload.mimeType = videoFile.type || "video/mp4";
    initPayload.fileSize = videoFile.size;
    initPayload.multipart = videoFile.size > 25 * 1024 * 1024;
  }

  if (thumbnailFile) {
    initPayload.thumbnailMimeType = thumbnailFile.type || "image/jpeg";
    initPayload.thumbnailSize = thumbnailFile.size;
  }

  const auth = await callVideoEdgeFunction<{
    videoId: string;
    uploadMode?: "single" | "multipart";
    r2Key?: string;
    uploadUrl?: string;
    uploadId?: string;
    partSize?: number;
    partUrls?: Array<{ partNumber: number; url: string }>;
    thumbnailKey?: string;
    thumbnailUploadUrl?: string;
  }>("admin-video-upload", initPayload);

  let uploadedVideoBytes = 0;
  let uploadedThumbBytes = 0;
  const emitProgress = () => {
    const loaded = uploadedVideoBytes + uploadedThumbBytes;
    const percent = totalBytes > 0 ? Math.min(99, Math.round((loaded / totalBytes) * 100)) : 0;
    onProgress?.({
      phase: "uploading",
      percent,
      uploadedBytes: loaded,
      totalBytes,
    });
  };

  const completedParts: Array<{ partNumber: number; etag: string }> = [];

  try {
    if (videoFile && auth.r2Key) {
      if (auth.uploadMode === "multipart" && auth.uploadId && auth.partUrls?.length) {
        const partSize = auth.partSize ?? 10 * 1024 * 1024;
        let completedBytes = 0;
        for (const part of auth.partUrls) {
          const start = (part.partNumber - 1) * partSize;
          const end = Math.min(start + partSize, videoFile.size);
          const chunk = videoFile.slice(start, end);
          const { etag } = await uploadBlobWithProgress(
            part.url,
            chunk,
            "",
            (loaded) => {
              uploadedVideoBytes = completedBytes + loaded;
              emitProgress();
            },
            signal,
          );
          completedBytes += chunk.size;
          uploadedVideoBytes = completedBytes;
          emitProgress();
          if (!etag) {
            throw new Error(
              "Upload part succeeded, but the ETag header was not exposed by Cloudflare R2 CORS. Add 'ETag' to ExposeHeaders in your R2 bucket CORS policy.",
            );
          }
          completedParts.push({
            partNumber: part.partNumber,
            etag,
          });
        }
      } else if (auth.uploadUrl) {
        await uploadBlobWithProgress(
          auth.uploadUrl,
          videoFile,
          videoFile.type || "video/mp4",
          (loaded) => {
            uploadedVideoBytes = loaded;
            emitProgress();
          },
          signal,
        );
      }
    }

    if (thumbnailFile && auth.thumbnailUploadUrl) {
      await uploadBlobWithProgress(
        auth.thumbnailUploadUrl,
        thumbnailFile,
        thumbnailFile.type || "image/jpeg",
        (loaded) => {
          uploadedThumbBytes = loaded;
          emitProgress();
        },
        signal,
      );
    }
  } catch (err) {
    if (auth.uploadMode === "multipart" && auth.r2Key && auth.uploadId) {
      await callVideoEdgeFunction("admin-video-upload", {
        action: "abort_multipart",
        r2Key: auth.r2Key,
        uploadId: auth.uploadId,
      }).catch(() => {});
    }
    throw err;
  }

  onProgress?.({
    phase: "finalizing",
    percent: 100,
    uploadedBytes: totalBytes,
    totalBytes,
  });

  return callVideoEdgeFunction<{ video: Record<string, unknown> }>(
    "admin-video-complete",
    {
      videoId: auth.videoId,
      r2Key: auth.r2Key,
      thumbnailR2Key: auth.thumbnailKey,
      uploadId: auth.uploadId,
      parts: completedParts.length ? completedParts : undefined,
      durationSeconds: options.durationSeconds,
      mimeType: videoFile?.type || undefined,
      publish: options.publish === true,
    },
  );
}
