export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      backup_jobs: {
        Row: {
          bytes_uploaded: number
          error_message: string | null
          files_skipped: number
          files_uploaded: number
          finished_at: string | null
          id: string
          started_at: string
          status: Database["public"]["Enums"]["backup_job_status"]
          user_id: string
        }
        Insert: {
          bytes_uploaded?: number
          error_message?: string | null
          files_skipped?: number
          files_uploaded?: number
          finished_at?: string | null
          id?: string
          started_at?: string
          status?: Database["public"]["Enums"]["backup_job_status"]
          user_id: string
        }
        Update: {
          bytes_uploaded?: number
          error_message?: string | null
          files_skipped?: number
          files_uploaded?: number
          finished_at?: string | null
          id?: string
          started_at?: string
          status?: Database["public"]["Enums"]["backup_job_status"]
          user_id?: string
        }
        Relationships: []
      }
      files: {
        Row: {
          category: Database["public"]["Enums"]["file_category"]
          compressed: boolean
          content_hash: string
          created_at: string
          encrypted_size_bytes: number
          folder_path: string
          id: string
          iv: string
          last_modified_cloud: string | null
          mime_type: string | null
          original_name_encrypted: string
          original_name_hint: string | null
          region: string
          retention_days: number | null
          s3_bucket: string
          s3_etag: string | null
          s3_key: string
          s3_version_id: string | null
          size_bytes: number
          storage_class: Database["public"]["Enums"]["storage_class"]
          thumbnail_s3_key: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          category?: Database["public"]["Enums"]["file_category"]
          compressed?: boolean
          content_hash: string
          created_at?: string
          encrypted_size_bytes: number
          folder_path?: string
          id?: string
          iv: string
          last_modified_cloud?: string | null
          mime_type?: string | null
          original_name_encrypted: string
          original_name_hint?: string | null
          region: string
          retention_days?: number | null
          s3_bucket: string
          s3_etag?: string | null
          s3_key: string
          s3_version_id?: string | null
          size_bytes: number
          storage_class?: Database["public"]["Enums"]["storage_class"]
          thumbnail_s3_key?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: Database["public"]["Enums"]["file_category"]
          compressed?: boolean
          content_hash?: string
          created_at?: string
          encrypted_size_bytes?: number
          folder_path?: string
          id?: string
          iv?: string
          last_modified_cloud?: string | null
          mime_type?: string | null
          original_name_encrypted?: string
          original_name_hint?: string | null
          region?: string
          retention_days?: number | null
          s3_bucket?: string
          s3_etag?: string | null
          s3_key?: string
          s3_version_id?: string | null
          size_bytes?: number
          storage_class?: Database["public"]["Enums"]["storage_class"]
          thumbnail_s3_key?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pricing: {
        Row: {
          id: string
          min_storage_days: number
          price_get_per_1k: number
          price_per_gb_month: number
          price_put_per_1k: number
          price_transfer_out_per_gb: number
          region: string
          region_label: string
          storage_class: Database["public"]["Enums"]["storage_class"]
          updated_at: string
        }
        Insert: {
          id?: string
          min_storage_days?: number
          price_get_per_1k?: number
          price_per_gb_month: number
          price_put_per_1k?: number
          price_transfer_out_per_gb?: number
          region: string
          region_label: string
          storage_class: Database["public"]["Enums"]["storage_class"]
          updated_at?: string
        }
        Update: {
          id?: string
          min_storage_days?: number
          price_get_per_1k?: number
          price_per_gb_month?: number
          price_put_per_1k?: number
          price_transfer_out_per_gb?: number
          region?: string
          region_label?: string
          storage_class?: Database["public"]["Enums"]["storage_class"]
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          default_region: string
          default_storage_class: Database["public"]["Enums"]["storage_class"]
          display_name: string | null
          email: string | null
          encryption_salt: string
          encryption_verifier: string | null
          id: string
          quota_bytes: number
          retention_days: number | null
          updated_at: string
          used_bytes: number
        }
        Insert: {
          created_at?: string
          default_region?: string
          default_storage_class?: Database["public"]["Enums"]["storage_class"]
          display_name?: string | null
          email?: string | null
          encryption_salt: string
          encryption_verifier?: string | null
          id: string
          quota_bytes?: number
          retention_days?: number | null
          updated_at?: string
          used_bytes?: number
        }
        Update: {
          created_at?: string
          default_region?: string
          default_storage_class?: Database["public"]["Enums"]["storage_class"]
          display_name?: string | null
          email?: string | null
          encryption_salt?: string
          encryption_verifier?: string | null
          id?: string
          quota_bytes?: number
          retention_days?: number | null
          updated_at?: string
          used_bytes?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      backup_job_status: "running" | "completed" | "failed" | "cancelled"
      file_category: "photo" | "video" | "document" | "audio" | "other"
      storage_class:
        | "STANDARD"
        | "STANDARD_IA"
        | "GLACIER_IR"
        | "GLACIER"
        | "DEEP_ARCHIVE"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      backup_job_status: ["running", "completed", "failed", "cancelled"],
      file_category: ["photo", "video", "document", "audio", "other"],
      storage_class: [
        "STANDARD",
        "STANDARD_IA",
        "GLACIER_IR",
        "GLACIER",
        "DEEP_ARCHIVE",
      ],
    },
  },
} as const
