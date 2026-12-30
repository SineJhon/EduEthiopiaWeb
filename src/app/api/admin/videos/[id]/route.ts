import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import type { Database } from "@/lib/supabase/database.types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await apiActor(request, "admin");
    const { id } = await context.params;
    const videoId = id?.trim();
    if (!videoId) {
      return apiValidation("Video ID is required.");
    }

    const body = (await request.json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    if (!body) {
      return apiValidation("Invalid JSON request body.");
    }

    const { data: existing, error: fetchError } = await actor.supabase
      .from("videos")
      .select("*")
      .eq("id", videoId)
      .maybeSingle();

    if (fetchError) {
      throw new Error("Unable to load video record.");
    }
    if (!existing) {
      return apiValidation("Video not found.", 404);
    }

    const updates: Database["public"]["Tables"]["videos"]["Update"] = {
      updated_by: actor.userId,
    };

    if (body.title !== undefined) {
      const title = String(body.title).trim();
      if (title.length < 2 || title.length > 180) {
        return apiValidation("Title must be between 2 and 180 characters.");
      }
      updates.title = title;
    }

    if (body.description !== undefined) {
      const description = String(body.description).trim();
      if (description.length > 4000) {
        return apiValidation("Description cannot exceed 4000 characters.");
      }
      updates.description = description;
    }

    if (body.category !== undefined) {
      const category = String(body.category).trim();
      if (category.length < 2 || category.length > 100) {
        return apiValidation("Category must be between 2 and 100 characters.");
      }
      updates.category = category;
    }

    if (body.course !== undefined) {
      const course = String(body.course).trim();
      if (course.length > 140) {
        return apiValidation("Course cannot exceed 140 characters.");
      }
      updates.course = course;
    }

    if (body.subject !== undefined) {
      const subject = String(body.subject).trim();
      if (subject.length < 2 || subject.length > 140) {
        return apiValidation("Subject must be between 2 and 140 characters.");
      }
      updates.subject = subject;
    }

    if (body.unit !== undefined) {
      const unit = String(body.unit).trim();
      if (unit.length > 140) {
        return apiValidation("Unit cannot exceed 140 characters.");
      }
      updates.unit = unit;
    }

    if (body.duration_seconds !== undefined) {
      const duration = Number(body.duration_seconds);
      if (!Number.isFinite(duration) || duration < 0 || duration > 86400) {
        return apiValidation("Duration must be between 0 and 86400 seconds.");
      }
      updates.duration_seconds = Math.round(duration);
    }

    if (body.sort_order !== undefined) {
      const sortOrder = Number(body.sort_order);
      if (!Number.isFinite(sortOrder)) {
        return apiValidation("Sort order must be a valid number.");
      }
      updates.sort_order = Math.round(sortOrder);
    }

    if (body.status !== undefined) {
      const status = String(body.status);
      if (!["draft", "published", "archived"].includes(status)) {
        return apiValidation("Invalid publication status.");
      }
      if (
        status === "published" &&
        (!existing.r2_key ||
          existing.upload_status !== "ready" ||
          existing.file_size <= 0)
      ) {
        return apiValidation(
          "A video cannot be published until its video file upload is complete.",
          409,
        );
      }
      updates.status = status as "draft" | "published" | "archived";
    }

    const { data: updated, error: updateError } = await actor.supabase
      .from("videos")
      .update(updates)
      .eq("id", videoId)
      .select("*")
      .single();

    if (updateError || !updated) {
      return apiValidation(
        updateError?.message ?? "Video could not be updated.",
        400,
      );
    }

    await actor.supabase.from("admin_audit_logs").insert({
      actor_id: actor.userId,
      action:
        updates.status && updates.status !== existing.status
          ? `video.status_${updates.status}`
          : "video.updated",
      target_type: "video",
      target_id: videoId,
      before_context: {
        title: existing.title,
        status: existing.status,
        category: existing.category,
        subject: existing.subject,
      },
      after_context: {
        title: updated.title,
        status: updated.status,
        category: updated.category,
        subject: updated.subject,
      },
    });

    return Response.json({ video: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
