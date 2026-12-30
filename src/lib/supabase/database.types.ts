export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      universities: {
        Row: { id: string; name: string; slug: string; active: boolean; created_at: string; updated_at: string };
        Insert: { id?: string; name: string; slug: string; active?: boolean; created_at?: string; updated_at?: string };
        Update: { id?: string; name?: string; slug?: string; active?: boolean; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      payment_requests: {
        Row: { id: string; profile_id: string; method: "CBE" | "Telebirr"; reference: string; amount: number; currency: "ETB"; status: "pending" | "approved" | "rejected" | "needs_info"; receipt_path: string; idempotency_key: string; created_at: string; updated_at: string };
        Insert: { id?: string; profile_id: string; method: "CBE" | "Telebirr"; reference?: string; amount?: number; currency?: "ETB"; status?: "pending" | "approved" | "rejected" | "needs_info"; receipt_path: string; idempotency_key: string; created_at?: string; updated_at?: string };
        Update: { id?: string; profile_id?: string; method?: "CBE" | "Telebirr"; reference?: string; amount?: number; currency?: "ETB"; status?: "pending" | "approved" | "rejected" | "needs_info"; receipt_path?: string; idempotency_key?: string; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      profiles: {
        Row: { id: string; full_name: string; email: string; university_id: string; role: "student" | "admin"; created_at: string; updated_at: string };
        Insert: { id: string; full_name: string; email: string; university_id: string; role?: "student" | "admin"; created_at?: string; updated_at?: string };
        Update: { id?: string; full_name?: string; email?: string; university_id?: string; role?: "student" | "admin"; created_at?: string; updated_at?: string };
        Relationships: [{ foreignKeyName: "profiles_university_id_fkey"; columns: ["university_id"]; isOneToOne: false; referencedRelation: "universities"; referencedColumns: ["id"] }];
      };
      admin_audit_logs: {
        Row: { id: number; actor_id: string; action: string; target_type: string; target_id: string; occurred_at: string; before_context: Json | null; after_context: Json | null };
        Insert: { id?: never; actor_id: string; action: string; target_type: string; target_id: string; occurred_at?: string; before_context?: Json | null; after_context?: Json | null };
        Update: { id?: never; actor_id?: string; action?: string; target_type?: string; target_id?: string; occurred_at?: string; before_context?: Json | null; after_context?: Json | null };
        Relationships: [{ foreignKeyName: "admin_audit_logs_actor_id_fkey"; columns: ["actor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }];
      };
      videos: {
        Row: {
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
          mime_type: "video/mp4" | "video/webm" | "video/quicktime" | "application/x-mpegURL";
          status: "draft" | "published" | "archived";
          upload_status: "pending" | "ready" | "failed";
          sort_order: number;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string;
          category: string;
          course?: string;
          subject: string;
          unit?: string;
          r2_key?: string | null;
          thumbnail_r2_key?: string | null;
          duration_seconds?: number;
          file_size?: number;
          mime_type?: "video/mp4" | "video/webm" | "video/quicktime" | "application/x-mpegURL";
          status?: "draft" | "published" | "archived";
          upload_status?: "pending" | "ready" | "failed";
          sort_order?: number;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string;
          category?: string;
          course?: string;
          subject?: string;
          unit?: string;
          r2_key?: string | null;
          thumbnail_r2_key?: string | null;
          duration_seconds?: number;
          file_size?: number;
          mime_type?: "video/mp4" | "video/webm" | "video/quicktime" | "application/x-mpegURL";
          status?: "draft" | "published" | "archived";
          upload_status?: "pending" | "ready" | "failed";
          sort_order?: number;
          created_by?: string;
          updated_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

/** Input shape accepted for a student's own profile update flow. */
export type StudentProfileUpdate = Pick<
  Database["public"]["Tables"]["profiles"]["Update"],
  "full_name" | "university_id"
>;
