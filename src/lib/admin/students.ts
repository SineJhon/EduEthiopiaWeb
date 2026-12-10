import "server-only";
import type { Json } from "@/lib/supabase/database.types";
import type { createClient } from "@/lib/supabase/server";
type AuthenticatedSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type StudentRecord = {
  id: string;
  full_name: string;
  email: string;
  university_name: string;
  created_at: string;
};

export type StudentDirectoryResult = {
  total_count: number;
  page: number;
  page_size: number;
  items: StudentRecord[];
};

type JsonObject = { [key: string]: Json | undefined };
type StudentRpcResponse = { data: Json | null; error: { message: string } | null };
type StudentRpcClient = {
  rpc(name: "admin_list_students", args: { p_page: number; p_page_size: number; p_search: string | null; p_university_id: string | null }): PromiseLike<StudentRpcResponse>;
  rpc(name: "admin_get_student", args: { p_student_id: string }): PromiseLike<StudentRpcResponse>;
};

function asObject(value: Json | null): JsonObject {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Student data could not be read.");
  }
  return value as JsonObject;
}

function asText(value: Json | undefined): string {
  if (typeof value !== "string") throw new Error("Student data could not be read.");
  return value;
}

function asInteger(value: Json | undefined): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Student directory data could not be read.");
  }
  return value;
}

function parseStudent(value: Json): StudentRecord {
  const item = asObject(value);
  return {
    id: asText(item.id),
    full_name: asText(item.full_name),
    email: asText(item.email),
    university_name: asText(item.university_name),
    created_at: asText(item.created_at),
  };
}

export async function getStudentDirectory(
  supabase: AuthenticatedSupabaseClient,
  input: { page: number; pageSize: number; search: string; universityId: string | null },
): Promise<StudentDirectoryResult> {
  const client = supabase as unknown as StudentRpcClient;
  const { data, error } = await client.rpc("admin_list_students", {
    p_page: input.page,
    p_page_size: input.pageSize,
    p_search: input.search || null,
    p_university_id: input.universityId,
  });

  if (error) throw new Error("The student directory is temporarily unavailable.");

  const result = asObject(data);
  const items = result.items;
  if (!Array.isArray(items)) throw new Error("Student directory data could not be read.");

  return {
    total_count: asInteger(result.total_count),
    page: asInteger(result.page),
    page_size: asInteger(result.page_size),
    items: items.map(parseStudent),
  };
}

export async function getStudentDetails(
  supabase: AuthenticatedSupabaseClient,
  studentId: string,
): Promise<StudentRecord | null> {
  const client = supabase as unknown as StudentRpcClient;
  const { data, error } = await client.rpc("admin_get_student", {
    p_student_id: studentId,
  });

  if (error) throw new Error("Student details are temporarily unavailable.");
  if (data === null) return null;
  return parseStudent(data);
}
