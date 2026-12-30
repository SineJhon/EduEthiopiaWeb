"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  CircleDashed,
  Eye,
  Film,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AdminToastStack } from "@/components/admin/admin-toast";
import {
  callVideoEdgeFunction,
  extractVideoDuration,
  uploadVideoToR2,
  type UploadProgressState,
} from "@/lib/admin/video-upload-client";

interface VideoRecord {
  id: string;
  title: string;
  description: string;
  category: string;
  course: string;
  subject: string;
  unit: string;
  r2_key: string | null;
  thumbnail_r2_key: string | null;
  duration_seconds: number;
  file_size: number;
  mime_type: string;
  status: "draft" | "published" | "archived";
  upload_status: "pending" | "ready" | "failed";
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface VideoStats {
  total?: number;
  published?: number;
  drafts?: number;
  archived?: number;
  total_size_bytes?: number;
}

const DEFAULT_CATEGORIES = ["Freshman", "Pre-Engineering", "Others"];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** idx;
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

async function readJson(response: Response) {
  const body = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok) {
    throw new Error(
      String(
        (body.error as Record<string, unknown> | undefined)?.message ??
          "Request failed.",
      ),
    );
  }
  return body;
}

export function AdminVideoManager() {
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [stats, setStats] = useState<VideoStats>({});
  const [categories, setCategories] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "published" | "draft" | "archived"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("updated_desc");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Upload new video state
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newCategory, setNewCategory] = useState("Freshman");
  const [newCourse, setNewCourse] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [newSortOrder, setNewSortOrder] = useState(0);
  const [newDuration, setNewDuration] = useState(0);
  const [newPublishNow, setNewPublishNow] = useState(true);
  const [newVideoFile, setNewVideoFile] = useState<File | null>(null);
  const [newThumbFile, setNewThumbFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] =
    useState<UploadProgressState | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Edit metadata modal
  const [editingVideo, setEditingVideo] = useState<VideoRecord | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Replace file / thumbnail modal
  const [replacingVideo, setReplacingVideo] = useState<VideoRecord | null>(null);
  const [replaceVideoFile, setReplaceVideoFile] = useState<File | null>(null);
  const [replaceThumbFile, setReplaceThumbFile] = useState<File | null>(null);
  const [replaceDuration, setReplaceDuration] = useState(0);
  const [replacingBusy, setReplacingBusy] = useState(false);
  const [replaceProgress, setReplaceProgress] =
    useState<UploadProgressState | null>(null);

  // Preview modal
  const [previewModal, setPreviewModal] = useState<{
    title: string;
    url: string;
  } | null>(null);

  // Delete modal
  const [deletingVideo, setDeletingVideo] = useState<VideoRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Thumbnail signed URLs cache
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadVideos = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        page: String(page),
        status: statusFilter,
        sort: sortOrder,
      });
      if (debouncedSearch) qs.set("q", debouncedSearch);
      if (categoryFilter) qs.set("category", categoryFilter);
      if (subjectFilter) qs.set("subject", subjectFilter);

      const data = await readJson(
        await fetch(`/api/admin/videos?${qs.toString()}`),
      );
      const items = (data.items as VideoRecord[] | undefined) ?? [];
      setVideos(items);
      setTotal(Number(data.total ?? items.length));
      setStats((data.stats as VideoStats | undefined) ?? {});
      setCategories((data.categories as string[] | undefined) ?? []);
      setSubjects((data.subjects as string[] | undefined) ?? []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load videos.");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    statusFilter,
    sortOrder,
    debouncedSearch,
    categoryFilter,
    subjectFilter,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadVideos();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadVideos]);

  // Fetch signed thumbnail URLs for visible videos that have thumbnails
  useEffect(() => {
    let cancelled = false;
    const missing = videos.filter(
      (v) => v.thumbnail_r2_key && !thumbUrls[v.id],
    );
    if (!missing.length) return;

    void (async () => {
      const entries: Array<[string, string]> = [];
      for (const v of missing) {
        try {
          const res = await callVideoEdgeFunction<{ url?: string }>(
            "get-video-url",
            { videoId: v.id, kind: "thumbnail" },
          );
          if (res.url) entries.push([v.id, res.url]);
        } catch {
          // Ignore thumbnail preview errors
        }
      }
      if (!cancelled && entries.length) {
        setThumbUrls((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [videos, thumbUrls]);

  async function handleSelectNewVideo(file: File | null) {
    setNewVideoFile(file);
    if (file) {
      const dur = await extractVideoDuration(file);
      setNewDuration(dur);
    } else {
      setNewDuration(0);
    }
  }

  async function handleSelectReplaceVideo(file: File | null) {
    setReplaceVideoFile(file);
    if (file) {
      const dur = await extractVideoDuration(file);
      setReplaceDuration(dur);
    } else if (replacingVideo) {
      setReplaceDuration(replacingVideo.duration_seconds);
    }
  }

  async function handleCreateVideo(e: FormEvent) {
    e.preventDefault();
    if (!newVideoFile) {
      setError("Please select an MP4/WebM/MOV video file to upload.");
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setUploading(true);
    setError("");
    setNotice("");

    try {
      await uploadVideoToR2({
        title: newTitle.trim(),
        description: newDescription.trim(),
        category: newCategory.trim(),
        course: newCourse.trim(),
        subject: newSubject.trim(),
        unit: newUnit.trim(),
        sortOrder: newSortOrder,
        durationSeconds: newDuration,
        videoFile: newVideoFile,
        thumbnailFile: newThumbFile,
        publish: newPublishNow,
        onProgress: setUploadProgress,
        signal: controller.signal,
      });

      setNotice(`Video "${newTitle.trim()}" uploaded successfully.`);
      setNewTitle("");
      setNewDescription("");
      setNewCourse("");
      setNewSubject("");
      setNewUnit("");
      setNewSortOrder(0);
      setNewDuration(0);
      setNewVideoFile(null);
      setNewThumbFile(null);
      setShowUploadPanel(false);
      await loadVideos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video upload failed.");
    } finally {
      setUploading(false);
      setUploadProgress(null);
      abortRef.current = null;
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingVideo) return;
    setEditSaving(true);
    setError("");
    setNotice("");

    try {
      await readJson(
        await fetch(`/api/admin/videos/${editingVideo.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editingVideo.title,
            description: editingVideo.description,
            category: editingVideo.category,
            course: editingVideo.course,
            subject: editingVideo.subject,
            unit: editingVideo.unit,
            duration_seconds: editingVideo.duration_seconds,
            sort_order: editingVideo.sort_order,
          }),
        }),
      );
      setNotice(`Updated "${editingVideo.title}".`);
      setEditingVideo(null);
      await loadVideos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update video.");
    } finally {
      setEditSaving(false);
    }
  }

  async function handleTogglePublish(video: VideoRecord) {
    const nextStatus = video.status === "published" ? "draft" : "published";
    setError("");
    setNotice("");
    try {
      await readJson(
        await fetch(`/api/admin/videos/${video.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }),
      );
      setNotice(
        nextStatus === "published"
          ? `"${video.title}" is now published.`
          : `"${video.title}" moved to drafts.`,
      );
      await loadVideos();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update status.",
      );
    }
  }

  async function handleReplaceFiles(e: FormEvent) {
    e.preventDefault();
    if (!replacingVideo) return;
    if (!replaceVideoFile && !replaceThumbFile) {
      setError("Select a new video file and/or thumbnail image.");
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setReplacingBusy(true);
    setError("");
    setNotice("");

    try {
      await uploadVideoToR2({
        videoId: replacingVideo.id,
        durationSeconds: replaceVideoFile
          ? replaceDuration
          : replacingVideo.duration_seconds,
        videoFile: replaceVideoFile,
        thumbnailFile: replaceThumbFile,
        onProgress: setReplaceProgress,
        signal: controller.signal,
      });

      setThumbUrls((prev) => {
        const copy = { ...prev };
        delete copy[replacingVideo.id];
        return copy;
      });
      setNotice(`Updated media files for "${replacingVideo.title}".`);
      setReplacingVideo(null);
      setReplaceVideoFile(null);
      setReplaceThumbFile(null);
      await loadVideos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "File replacement failed.");
    } finally {
      setReplacingBusy(false);
      setReplaceProgress(null);
      abortRef.current = null;
    }
  }

  async function handlePreview(video: VideoRecord) {
    setError("");
    try {
      const res = await callVideoEdgeFunction<{ url?: string }>(
        "get-video-url",
        { videoId: video.id, kind: "video" },
      );
      if (!res.url) throw new Error("Playback URL was not returned.");
      setPreviewModal({ title: video.title, url: res.url });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load video preview.",
      );
    }
  }

  async function handleDeleteConfirm() {
    if (!deletingVideo) return;
    setDeleteBusy(true);
    setError("");
    setNotice("");

    try {
      await callVideoEdgeFunction("admin-video-delete", {
        videoId: deletingVideo.id,
      });
      setNotice(`Deleted "${deletingVideo.title}" and its R2 storage objects.`);
      setDeletingVideo(null);
      await loadVideos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete video.");
    } finally {
      setDeleteBusy(false);
    }
  }

  const allCategoryOptions = Array.from(
    new Set([...DEFAULT_CATEGORIES, ...categories]),
  );

  return (
    <main className="admin-content admin-operations" aria-labelledby="admin-videos-title">
      <AdminToastStack
        error={error}
        notice={notice}
        onClearError={() => setError("")}
        onClearNotice={() => setNotice("")}
      />

      <div className="admin-operations-heading">
        <div>
          <p className="admin-eyebrow">Administration / Videos</p>
          <h1 id="admin-videos-title">Video library & R2 delivery</h1>
        </div>
        <button
          type="button"
          className="admin-primary-button"
          onClick={() => setShowUploadPanel((prev) => !prev)}
        >
          <Plus size={16} aria-hidden="true" />
          <span>{showUploadPanel ? "Close uploader" : "Upload video"}</span>
        </button>
      </div>

      <div className="admin-stat-grid">
        <article className="admin-stat-card">
          <p className="admin-stat-label">Total videos</p>
          <p className="admin-stat-value">{stats.total ?? 0}</p>
        </article>
        <article className="admin-stat-card">
          <p className="admin-stat-label">Published</p>
          <p className="admin-stat-value">{stats.published ?? 0}</p>
        </article>
        <article className="admin-stat-card">
          <p className="admin-stat-label">Drafts</p>
          <p className="admin-stat-value">{stats.drafts ?? 0}</p>
        </article>
        <article className="admin-stat-card">
          <p className="admin-stat-label">R2 storage used</p>
          <p className="admin-stat-value">
            {formatBytes(Number(stats.total_size_bytes ?? 0))}
          </p>
        </article>
      </div>

      {showUploadPanel && (
        <form
          className="admin-operation-card admin-content-create"
          onSubmit={(e) => void handleCreateVideo(e)}
        >
          <h2>Upload new video to Cloudflare R2</h2>
          <div className="admin-form-grid">
            <label>
              Title *
              <input
                type="text"
                required
                minLength={2}
                maxLength={180}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Unit 1: Limits & Continuity"
                disabled={uploading}
              />
            </label>
            <label>
              Category *
              <input
                type="text"
                list="video-category-list"
                required
                minLength={2}
                maxLength={100}
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Freshman, Pre-Engineering, Others"
                disabled={uploading}
              />
              <datalist id="video-category-list">
                {allCategoryOptions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label>
              Course
              <input
                type="text"
                maxLength={140}
                value={newCourse}
                onChange={(e) => setNewCourse(e.target.value)}
                placeholder="e.g., Math 1011"
                disabled={uploading}
              />
            </label>
            <label>
              Subject *
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="e.g., Mathematics for Natural Science"
                disabled={uploading}
              />
            </label>
            <label>
              Unit / Chapter
              <input
                type="text"
                maxLength={140}
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                placeholder="e.g., Unit 1"
                disabled={uploading}
              />
            </label>
            <label>
              Sort order
              <input
                type="number"
                value={newSortOrder}
                onChange={(e) => setNewSortOrder(Number(e.target.value) || 0)}
                disabled={uploading}
              />
            </label>
            <label className="admin-form-wide">
              Description
              <textarea
                rows={2}
                maxLength={4000}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Brief summary of what students will learn in this lesson"
                disabled={uploading}
              />
            </label>
            <label>
              Video file (MP4 H.264/AAC recommended) *
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                required
                disabled={uploading}
                onChange={(e) =>
                  void handleSelectNewVideo(e.target.files?.[0] ?? null)
                }
              />
              {newVideoFile && (
                <small style={{ display: "block", marginTop: 4 }}>
                  Size: {formatBytes(newVideoFile.size)} · Detected duration:{" "}
                  {formatDuration(newDuration)}
                </small>
              )}
            </label>
            <label>
              Thumbnail image (JPEG, PNG, WebP)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                disabled={uploading}
                onChange={(e) =>
                  setNewThumbFile(e.target.files?.[0] ?? null)
                }
              />
              {newThumbFile && (
                <small style={{ display: "block", marginTop: 4 }}>
                  Thumbnail: {formatBytes(newThumbFile.size)}
                </small>
              )}
            </label>
            <label>
              Duration (seconds)
              <input
                type="number"
                min={0}
                max={86400}
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value) || 0)}
                disabled={uploading}
              />
            </label>
            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={newPublishNow}
                onChange={(e) => setNewPublishNow(e.target.checked)}
                disabled={uploading}
              />
              Publish immediately after upload
            </label>
          </div>

          {uploadProgress && (
            <div
              style={{
                marginTop: 16,
                marginBottom: 16,
                padding: 12,
                borderRadius: 10,
                border: "1px solid var(--admin-border, #e2e8f0)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 6,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <span>
                  {uploadProgress.phase === "authorizing"
                    ? "Authorizing secure R2 upload…"
                    : uploadProgress.phase === "finalizing"
                    ? "Verifying upload & saving metadata…"
                    : `Uploading directly to Cloudflare R2 (${formatBytes(uploadProgress.uploadedBytes)} / ${formatBytes(uploadProgress.totalBytes)})`}
                </span>
                <span>{uploadProgress.percent}%</span>
              </div>
              <div
                style={{
                  height: 8,
                  borderRadius: 999,
                  background: "rgba(148, 163, 184, 0.25)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${uploadProgress.percent}%`,
                    height: "100%",
                    background: "var(--admin-accent, #2563eb)",
                    transition: "width 150ms ease",
                  }}
                />
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <button
              className="admin-primary-button"
              type="submit"
              disabled={uploading}
            >
              <Upload size={16} aria-hidden="true" />
              <span>{uploading ? "Uploading…" : "Upload to R2"}</span>
            </button>
            {uploading && (
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => abortRef.current?.abort()}
              >
                Cancel upload
              </button>
            )}
          </div>
        </form>
      )}

      <section
        className="admin-student-directory-panel"
        aria-label="Search and filter videos"
      >
        <div className="admin-student-search-bar admin-university-search-bar">
          <div className="admin-student-search">
            <div className="admin-student-search-box">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, course, subject, or unit…"
                aria-label="Search videos"
              />
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              {allCategoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by subject"
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value);
                setPage(1);
              }}
              aria-label="Sort videos"
            >
              <option value="updated_desc">Newest updated</option>
              <option value="sort_order_asc">Sort order</option>
              <option value="title_asc">Title A–Z</option>
              <option value="title_desc">Title Z–A</option>
              <option value="updated_asc">Oldest updated</option>
            </select>
          </div>
        </div>

        <div className="admin-filter-tabs" role="tablist" aria-label="Filter by status">
          {(["all", "published", "draft", "archived"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab}
              className={
                statusFilter === tab
                  ? "admin-filter-tab active"
                  : "admin-filter-tab"
              }
              onClick={() => {
                setStatusFilter(tab);
                setPage(1);
              }}
            >
              {tab === "all"
                ? "All"
                : tab === "published"
                ? "Published"
                : tab === "draft"
                ? "Drafts"
                : "Archived"}
            </button>
          ))}
          <span className="admin-result-count" style={{ marginLeft: "auto" }}>
            {total} video{total === 1 ? "" : "s"}
          </span>
        </div>
      </section>

      {loading ? (
        <div className="admin-empty-state admin-empty-card" role="status">
          <span className="admin-empty-icon" aria-hidden="true">
            <CircleDashed size={18} />
          </span>
          <div className="admin-empty-copy">
            <strong>Loading video library…</strong>
            <p>Fetching video records from Supabase.</p>
          </div>
        </div>
      ) : !videos.length ? (
        <div className="admin-empty-state admin-empty-card" role="status">
          <span className="admin-empty-icon" aria-hidden="true">
            <Film size={18} />
          </span>
          <div className="admin-empty-copy">
            <strong>No videos found</strong>
            <p>
              {debouncedSearch || statusFilter !== "all" || categoryFilter || subjectFilter
                ? "Try clearing your search or filters."
                : "Click Upload video above to add your first lesson."}
            </p>
          </div>
        </div>
      ) : (
        <div className="admin-review-list">
          {videos.map((video) => (
            <article className="admin-review-card" key={video.id}>
              <div
                style={{
                  display: "flex",
                  gap: 16,
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    width: 144,
                    height: 82,
                    borderRadius: 8,
                    overflow: "hidden",
                    background: "rgba(15, 23, 42, 0.08)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {thumbUrls[video.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbUrls[video.id]}
                      alt={video.title}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                    />
                  ) : (
                    <Film size={24} aria-hidden="true" />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 220 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <strong>{video.title}</strong>
                    <span
                      className={`admin-status-pill ${
                        video.status === "published"
                          ? "status-approved"
                          : "status-pending"
                      }`}
                    >
                      {video.status}
                    </span>
                    {video.upload_status !== "ready" && (
                      <span className="admin-status-pill status-pending">
                        upload: {video.upload_status}
                      </span>
                    )}
                  </div>
                  <p style={{ margin: "4px 0", opacity: 0.85, fontSize: 13 }}>
                    {video.category}
                    {video.course ? ` · ${video.course}` : ""} · {video.subject}
                    {video.unit ? ` · ${video.unit}` : ""}
                  </p>
                  {video.description && (
                    <p style={{ margin: "4px 0", fontSize: 13, opacity: 0.75 }}>
                      {video.description}
                    </p>
                  )}
                  <p style={{ margin: "6px 0 0", fontSize: 12, opacity: 0.7 }}>
                    Duration: {formatDuration(video.duration_seconds)} · Size:{" "}
                    {formatBytes(video.file_size)} · Sort: {video.sort_order} ·{" "}
                    {video.mime_type}
                  </p>
                </div>
              </div>

              <div className="admin-review-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={() => void handlePreview(video)}
                  disabled={video.upload_status !== "ready"}
                >
                  <Eye size={14} aria-hidden="true" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={() => setEditingVideo({ ...video })}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>Edit details</span>
                </button>
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={() => {
                    setReplacingVideo(video);
                    setReplaceVideoFile(null);
                    setReplaceThumbFile(null);
                    setReplaceDuration(video.duration_seconds);
                  }}
                >
                  <ImagePlus size={14} aria-hidden="true" />
                  <span>Replace media</span>
                </button>
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={() => void handleTogglePublish(video)}
                  disabled={
                    video.status !== "published" &&
                    video.upload_status !== "ready"
                  }
                >
                  {video.status === "published" ? (
                    <>
                      <RefreshCw size={14} aria-hidden="true" />
                      <span>Unpublish</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>Publish</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="admin-danger-outline-button"
                  onClick={() => setDeletingVideo(video)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {total > 25 && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 16,
          }}
        >
          <button
            type="button"
            className="admin-secondary-button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>
            Page {page} of {Math.max(1, Math.ceil(total / 25))}
          </span>
          <button
            type="button"
            className="admin-secondary-button"
            disabled={page * 25 >= total}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}

      {/* Edit metadata modal */}
      {editingVideo && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="admin-operation-card"
            style={{ width: "min(640px, 94vw)", maxHeight: "90vh", overflowY: "auto" }}
            onSubmit={(e) => void handleSaveEdit(e)}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2>Edit video details</h2>
              <button
                type="button"
                className="admin-icon-button"
                onClick={() => setEditingVideo(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="admin-form-grid">
              <label>
                Title *
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={180}
                  value={editingVideo.title}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, title: e.target.value })
                  }
                />
              </label>
              <label>
                Category *
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={editingVideo.category}
                  onChange={(e) =>
                    setEditingVideo({
                      ...editingVideo,
                      category: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Course
                <input
                  type="text"
                  maxLength={140}
                  value={editingVideo.course}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, course: e.target.value })
                  }
                />
              </label>
              <label>
                Subject *
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={editingVideo.subject}
                  onChange={(e) =>
                    setEditingVideo({
                      ...editingVideo,
                      subject: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Unit
                <input
                  type="text"
                  maxLength={140}
                  value={editingVideo.unit}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, unit: e.target.value })
                  }
                />
              </label>
              <label>
                Duration (seconds)
                <input
                  type="number"
                  min={0}
                  max={86400}
                  value={editingVideo.duration_seconds}
                  onChange={(e) =>
                    setEditingVideo({
                      ...editingVideo,
                      duration_seconds: Number(e.target.value) || 0,
                    })
                  }
                />
              </label>
              <label>
                Sort order
                <input
                  type="number"
                  value={editingVideo.sort_order}
                  onChange={(e) =>
                    setEditingVideo({
                      ...editingVideo,
                      sort_order: Number(e.target.value) || 0,
                    })
                  }
                />
              </label>
              <label className="admin-form-wide">
                Description
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={editingVideo.description}
                  onChange={(e) =>
                    setEditingVideo({
                      ...editingVideo,
                      description: e.target.value,
                    })
                  }
                />
              </label>
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 14 }}>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => setEditingVideo(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="admin-primary-button"
                disabled={editSaving}
              >
                {editSaving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Replace video / thumbnail modal */}
      {replacingVideo && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="admin-operation-card"
            style={{ width: "min(560px, 94vw)" }}
            onSubmit={(e) => void handleReplaceFiles(e)}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2>Replace media: {replacingVideo.title}</h2>
              <button
                type="button"
                className="admin-icon-button"
                onClick={() => !replacingBusy && setReplacingVideo(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="admin-form-grid">
              <label className="admin-form-wide">
                New video file (optional)
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                  disabled={replacingBusy}
                  onChange={(e) =>
                    void handleSelectReplaceVideo(e.target.files?.[0] ?? null)
                  }
                />
                {replaceVideoFile && (
                  <small>
                    Size: {formatBytes(replaceVideoFile.size)} · Duration:{" "}
                    {formatDuration(replaceDuration)}
                  </small>
                )}
              </label>
              <label className="admin-form-wide">
                New thumbnail image (optional)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  disabled={replacingBusy}
                  onChange={(e) =>
                    setReplaceThumbFile(e.target.files?.[0] ?? null)
                  }
                />
              </label>
            </div>
            {replaceProgress && (
              <div style={{ marginTop: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                  <span>Uploading replacement…</span>
                  <span>{replaceProgress.percent}%</span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 999,
                    background: "rgba(148, 163, 184, 0.25)",
                    overflow: "hidden",
                    marginTop: 6,
                  }}
                >
                  <div
                    style={{
                      width: `${replaceProgress.percent}%`,
                      height: "100%",
                      background: "var(--admin-accent, #2563eb)",
                    }}
                  />
                </div>
              </div>
            )}
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 14 }}>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() =>
                  replacingBusy
                    ? abortRef.current?.abort()
                    : setReplacingVideo(null)
                }
              >
                {replacingBusy ? "Abort" : "Cancel"}
              </button>
              <button
                type="submit"
                className="admin-primary-button"
                disabled={replacingBusy}
              >
                {replacingBusy ? "Uploading…" : "Upload & replace"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Video preview modal */}
      {previewModal && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div
            className="admin-operation-card"
            style={{ width: "min(760px, 94vw)" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2>{previewModal.title}</h2>
              <button
                type="button"
                className="admin-icon-button"
                onClick={() => setPreviewModal(null)}
                aria-label="Close preview"
              >
                <X size={18} />
              </button>
            </div>
            <video
              src={previewModal.url}
              controls
              autoPlay
              style={{ width: "100%", borderRadius: 8, maxHeight: "70vh" }}
            />
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deletingVideo && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div
            className="admin-operation-card"
            style={{ width: "min(460px, 94vw)" }}
          >
            <h2>Delete video permanently?</h2>
            <p style={{ margin: "8px 0 16px" }}>
              This will delete <strong>{deletingVideo.title}</strong> and remove
              its video and thumbnail files from Cloudflare R2. This action cannot
              be undone.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="admin-secondary-button"
                disabled={deleteBusy}
                onClick={() => setDeletingVideo(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-danger-outline-button"
                disabled={deleteBusy}
                onClick={() => void handleDeleteConfirm()}
              >
                {deleteBusy ? "Deleting…" : "Delete video"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
