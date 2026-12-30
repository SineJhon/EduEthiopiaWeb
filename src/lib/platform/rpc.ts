import "server-only";
import type { Json } from "@/lib/supabase/database.types";

type RpcError = { code?: string; message: string; details?: string | null; hint?: string | null };
type RpcResponse = { data: Json | string | null; error: RpcError | null };
type PageArgs = { p_page?: number; p_page_size?: number };

type PlatformRpcClient = {
  rpc(name: "payment_methods_for_students", args?: Record<string, never>): PromiseLike<RpcResponse>;
  rpc(name: "admin_payment_methods", args?: Record<string, never>): PromiseLike<RpcResponse>;
  rpc(name: "admin_save_payment_method_details", args: { p_method: string; p_account_holder: string; p_account_identifier: string; p_instructions: string; p_additional_info: string; p_active: boolean; p_display_order: number }): PromiseLike<RpcResponse>;
  rpc(name: "admin_update_payment_method", args: { p_method: string; p_account_holder: string; p_account_identifier: string; p_instructions: string; p_active: boolean }): PromiseLike<RpcResponse>;
  rpc(name: "student_submit_payment" | "student_overwrite_payment", args: { p_method: string; p_reference: string; p_receipt_path: string; p_idempotency_key: string }): PromiseLike<RpcResponse>;
  rpc(name: "student_resubmit_payment", args: { p_request_id: string; p_reference: string; p_receipt_path: string }): PromiseLike<RpcResponse>;
  rpc(name: "student_list_payment_requests", args?: Record<string, never>): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_payment_requests", args: { p_status?: string | null; p_search?: string | null } & PageArgs): PromiseLike<RpcResponse>;
  rpc(name: "admin_get_payment_request", args: { p_request_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_review_payment", args: { p_request_id: string; p_action: string; p_reason?: string }): PromiseLike<RpcResponse>;
  rpc(name: "student_access_overview", args?: Record<string, never>): PromiseLike<RpcResponse>;
  rpc(name: "student_check_content_access", args: { p_department: string; p_subject: string; p_content_type: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_entitlements", args: { p_search?: string | null; p_access?: string; p_page?: number; p_page_size?: number }): PromiseLike<RpcResponse>;
  rpc(name: "admin_get_student_operations", args: { p_student_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_students", args: { p_page: number; p_page_size: number; p_search: string | null; p_university_id: string | null }): PromiseLike<RpcResponse>;
  rpc(name: "admin_get_student", args: { p_student_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "student_list_published_content", args: { p_search?: string | null; p_page?: number; p_page_size?: number }): PromiseLike<RpcResponse>;
  rpc(name: "student_content_file_path", args: { p_file_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_content", args: { p_status?: string; p_search?: string | null; p_university_id?: string | null; p_page?: number; p_page_size?: number }): PromiseLike<RpcResponse>;
  rpc(name: "admin_get_content", args: { p_content_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_save_content", args: { p_content_id: string | null; p_title: string; p_description: string; p_subject: string; p_module: string; p_content_type: string; p_university_id: string | null }): PromiseLike<RpcResponse>;
  rpc(name: "admin_set_content_state", args: { p_content_id: string; p_status: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_content_management", args: { p_status: string; p_search: string | null; p_university_id: string | null; p_subject: string | null; p_content_type: string; p_access: string; p_sort: string; p_page: number; p_page_size: number }): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_videos", args: { p_status: string; p_search: string | null; p_category: string | null; p_subject: string | null; p_sort: string; p_page: number; p_page_size: number }): PromiseLike<RpcResponse>;
  rpc(name: "student_list_published_videos", args: { p_category: string | null; p_subject: string | null; p_search: string | null; p_page: number; p_page_size: number }): PromiseLike<RpcResponse>;
  rpc(name: "admin_set_content_access_tier", args: { p_content_id: string; p_is_free_preview: boolean }): PromiseLike<RpcResponse>;
  rpc(name: "admin_find_file_blob", args: { p_sha256: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_attach_content_file", args: { p_content_id: string; p_storage_path: string; p_file_name: string; p_mime_type: string; p_file_size: number; p_sha256: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_content_file_path", args: { p_file_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_audit_logs", args: { p_search?: string | null; p_page?: number; p_page_size?: number }): PromiseLike<RpcResponse>;
  rpc(name: "admin_dashboard_overview", args?: Record<string, never>): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_students_filtered", args: { p_page: number; p_page_size: number; p_search: string | null; p_university_id: string | null; p_from: string | null; p_to: string | null; p_access: string; p_payment: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_student_management_detail", args: { p_student_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_update_student_profile", args: { p_student_id: string; p_full_name: string; p_university_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_universities", args: { p_page: number; p_page_size: number; p_search: string | null }): PromiseLike<RpcResponse>;
  rpc(name: "admin_save_university", args: { p_university_id: string | null; p_name: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_set_university_active", args: { p_university_id: string; p_active: boolean }): PromiseLike<RpcResponse>;
  rpc(name: "admin_delete_university", args: { p_university_id: string }): PromiseLike<RpcResponse>;
  rpc(name: "admin_list_payment_requests_filtered", args: { p_status: string | null; p_method: string | null; p_search: string | null; p_from: string | null; p_to: string | null; p_sort: string; p_page: number; p_page_size: number }): PromiseLike<RpcResponse>;
  rpc(name: "admin_payment_dashboard_stats", args?: Record<string, never>): PromiseLike<RpcResponse>;
};

/** RPC declarations for additive platform migrations, kept separate from the existing generated schema. */
export function platformRpc(client: unknown): PlatformRpcClient {
  const invoke = (client as { rpc: unknown }).rpc as (
    name: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<RpcResponse>;

  const rpc = (name: string, args?: Record<string, unknown>) =>
    Promise.resolve(invoke.call(client, name, args)).then((response) => {
      if (response.error) {
        console.error("Supabase RPC failed", {
          function: name,
          code: response.error.code ?? null,
          message: response.error.message,
          details: response.error.details ?? null,
          hint: response.error.hint ?? null,
        });
      }
      return response;
    });

  return { rpc } as PlatformRpcClient;
}

export function rpcObject(value: Json | string | null): Record<string, Json | undefined> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The database returned an invalid response.");
  }
  return value as Record<string, Json | undefined>;
}

export function rpcArray(value: Json | undefined): Json[] {
  if (!Array.isArray(value)) throw new Error("The database returned an invalid response.");
  return value;
}
