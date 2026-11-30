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
owned_assets: {
Row: {
id: string;
workspace_id: string;
kind: string;
name: string;
currency_code: string;
estimated_value_minor: number | null;
valued_on: string | null;
ownership_bps: number;
purchased_on: string | null;
purchase_price_minor: number | null;
location: string | null;
area_m2: number | null;
parcel: string | null;
plate: string | null;
make_model: string | null;
notes: string | null;
is_archived: boolean;
created_at: string;
updated_at: string;
};
Insert: {
id?: string;
workspace_id: string;
kind: string;
name: string;
currency_code?: string;
estimated_value_minor?: number | null;
valued_on?: string | null;
ownership_bps?: number;
purchased_on?: string | null;
purchase_price_minor?: number | null;
location?: string | null;
area_m2?: number | null;
parcel?: string | null;
plate?: string | null;
make_model?: string | null;
notes?: string | null;
is_archived?: boolean;
created_at?: string;
updated_at?: string;
};
Update: {
id?: string;
workspace_id?: string;
kind?: string;
name?: string;
currency_code?: string;
estimated_value_minor?: number | null;
valued_on?: string | null;
ownership_bps?: number;
purchased_on?: string | null;
purchase_price_minor?: number | null;
location?: string | null;
area_m2?: number | null;
parcel?: string | null;
plate?: string | null;
make_model?: string | null;
notes?: string | null;
is_archived?: boolean;
created_at?: string;
updated_at?: string;
};
Relationships: [];
};
asset_valuations: {
Row: {
id: string;
workspace_id: string;
asset_id: string;
estimated_value_minor: number | null;
currency_code: string;
ownership_bps: number;
valued_on: string | null;
recorded_at: string;
};
Insert: {
id?: string;
workspace_id: string;
asset_id: string;
estimated_value_minor?: number | null;
currency_code: string;
ownership_bps: number;
valued_on?: string | null;
recorded_at?: string;
};
Update: {
id?: string;
workspace_id?: string;
asset_id?: string;
estimated_value_minor?: number | null;
currency_code?: string;
ownership_bps?: number;
valued_on?: string | null;
recorded_at?: string;
};
Relationships: [];
};

      accounts: {
        Row: {
          bank_code: string | null
          card_last_four: string | null
          created_at: string
          credit_limit_minor: number | null
          currency_code: string
          iban: string | null
          id: string
          is_archived: boolean
          minimum_payment_rate: number | null
          name: string
          opening_balance_minor: number
          opening_balance_set_at: string | null
          overdraft_limit_minor: number | null
          payment_due_day: number | null
          pos_commission_rate: number | null
          statement_day: number | null
          type: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          bank_code?: string | null
          card_last_four?: string | null
          created_at?: string
          credit_limit_minor?: number | null
          currency_code?: string
          iban?: string | null
          id?: string
          is_archived?: boolean
          minimum_payment_rate?: number | null
          name: string
          opening_balance_minor?: number
          opening_balance_set_at?: string | null
          overdraft_limit_minor?: number | null
          payment_due_day?: number | null
          pos_commission_rate?: number | null
          statement_day?: number | null
          type: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          bank_code?: string | null
          card_last_four?: string | null
          created_at?: string
          credit_limit_minor?: number | null
          currency_code?: string
          iban?: string | null
          id?: string
          is_archived?: boolean
          minimum_payment_rate?: number | null
          name?: string
          opening_balance_minor?: number
          opening_balance_set_at?: string | null
          overdraft_limit_minor?: number | null
          payment_due_day?: number | null
          pos_commission_rate?: number | null
          statement_day?: number | null
          type?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          color: string | null
          created_at: string
          icon: string | null
          id: string
          is_default: boolean
          kind: string
          name: string
          workspace_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          is_default?: boolean
          kind: string
          name: string
          workspace_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          is_default?: boolean
          kind?: string
          name?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          source: string
          subject: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          source?: string
          subject: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          source?: string
          subject?: string
          user_id?: string | null
        }
        Relationships: []
      }
      counterparties: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          tax_number: string | null
          type: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          tax_number?: string | null
          type?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          tax_number?: string | null
          type?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "counterparties_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      document_extractions: {
        Row: {
          created_at: string
          document_id: string
          id: string
          model: string | null
          provider: string
          raw_text: string | null
          structured_output: Json | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          document_id: string
          id?: string
          model?: string | null
          provider?: string
          raw_text?: string | null
          structured_output?: Json | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          document_id?: string
          id?: string
          model?: string | null
          provider?: string
          raw_text?: string | null
          structured_output?: Json | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_extractions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "financial_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_extractions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      document_fields: {
        Row: {
          bounding_box: Json | null
          confidence: number | null
          created_at: string
          document_id: string
          field_name: string
          id: string
          is_reviewed: boolean
          normalized_value: string | null
          page_number: number | null
          raw_value: string | null
          workspace_id: string
        }
        Insert: {
          bounding_box?: Json | null
          confidence?: number | null
          created_at?: string
          document_id: string
          field_name: string
          id?: string
          is_reviewed?: boolean
          normalized_value?: string | null
          page_number?: number | null
          raw_value?: string | null
          workspace_id: string
        }
        Update: {
          bounding_box?: Json | null
          confidence?: number | null
          created_at?: string
          document_id?: string
          field_name?: string
          id?: string
          is_reviewed?: boolean
          normalized_value?: string | null
          page_number?: number | null
          raw_value?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_fields_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "financial_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_fields_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      document_line_items: {
        Row: {
          amount_minor: number
          created_at: string
          description: string | null
          document_id: string
          id: string
          kind: string
          occurred_at: string | null
          quantity: number | null
          remaining_minor: number | null
          sort_order: number
          suggested_category_id: string | null
          tax_minor: number | null
          unit_price_minor: number | null
          workspace_id: string
        }
        Insert: {
          amount_minor: number
          created_at?: string
          description?: string | null
          document_id: string
          id?: string
          kind: string
          occurred_at?: string | null
          quantity?: number | null
          remaining_minor?: number | null
          sort_order?: number
          suggested_category_id?: string | null
          tax_minor?: number | null
          unit_price_minor?: number | null
          workspace_id: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          description?: string | null
          document_id?: string
          id?: string
          kind?: string
          occurred_at?: string | null
          quantity?: number | null
          remaining_minor?: number | null
          sort_order?: number
          suggested_category_id?: string | null
          tax_minor?: number | null
          unit_price_minor?: number | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_line_items_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "financial_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_line_items_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      document_processing_jobs: {
        Row: {
          attempt_count: number
          completed_at: string | null
          created_at: string
          document_id: string
          id: string
          last_error: string | null
          started_at: string | null
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          attempt_count?: number
          completed_at?: string | null
          created_at?: string
          document_id: string
          id?: string
          last_error?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          attempt_count?: number
          completed_at?: string | null
          created_at?: string
          document_id?: string
          id?: string
          last_error?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_processing_jobs_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "financial_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_processing_jobs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_documents: {
        Row: {
          content_hash: string | null
          counterparty_name: string | null
          created_at: string
          currency_code: string | null
          direction: string | null
          document_number: string | null
          document_type: string | null
          due_date: string | null
          extracted_summary: Json | null
          file_name: string
          file_size_bytes: number | null
          id: string
          issue_date: string | null
          mime_type: string
          obligation_id: string | null
          overall_confidence: number | null
          retain_original: boolean
          is_draft: boolean
          status: string
          storage_path: string
          suggested_category_id: string | null
          total_amount_minor: number | null
          transaction_id: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          content_hash?: string | null
          counterparty_name?: string | null
          created_at?: string
          currency_code?: string | null
          direction?: string | null
          document_number?: string | null
          document_type?: string | null
          due_date?: string | null
          extracted_summary?: Json | null
          file_name: string
          file_size_bytes?: number | null
          id?: string
          issue_date?: string | null
          mime_type: string
          obligation_id?: string | null
          overall_confidence?: number | null
          retain_original?: boolean
          is_draft?: boolean
          status?: string
          storage_path: string
          suggested_category_id?: string | null
          total_amount_minor?: number | null
          transaction_id?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          content_hash?: string | null
          counterparty_name?: string | null
          created_at?: string
          currency_code?: string | null
          direction?: string | null
          document_number?: string | null
          document_type?: string | null
          due_date?: string | null
          extracted_summary?: Json | null
          file_name?: string
          file_size_bytes?: number | null
          id?: string
          issue_date?: string | null
          mime_type?: string
          obligation_id?: string | null
          overall_confidence?: number | null
          retain_original?: boolean
          is_draft?: boolean
          status?: string
          storage_path?: string
          suggested_category_id?: string | null
          total_amount_minor?: number | null
          transaction_id?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_documents_obligation_id_fkey"
            columns: ["obligation_id"]
            isOneToOne: false
            referencedRelation: "obligations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_documents_suggested_category_id_fkey"
            columns: ["suggested_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_documents_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_documents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      installments: {
        Row: {
          amount_minor: number
          created_at: string
          due_date: string
          id: string
          installment_number: number
          interest_minor: number | null
          obligation_id: string
          principal_minor: number | null
          remaining_amount_minor: number
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          amount_minor: number
          created_at?: string
          due_date: string
          id?: string
          installment_number: number
          interest_minor?: number | null
          obligation_id: string
          principal_minor?: number | null
          remaining_amount_minor?: number
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          due_date?: string
          id?: string
          installment_number?: number
          interest_minor?: number | null
          obligation_id?: string
          principal_minor?: number | null
          remaining_amount_minor?: number
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "installments_obligation_id_fkey"
            columns: ["obligation_id"]
            isOneToOne: false
            referencedRelation: "obligations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      obligations: {
        Row: {
          asset_id: string | null;
          account_id: string | null
          bank_code: string | null
          category_id: string | null
          counterparty_id: string | null
          created_at: string
          currency_code: string
          direction: string
          document_type: string
          due_date: string | null
          fx_rate_try_minor: number | null
          id: string
          document_number: string | null
          notes: string | null
          instrument_status: string | null
          instrument_status_changed_at: string | null
          parent_obligation_id: string | null
          remaining_amount_minor: number
          service_code: string | null
          trial_ends_on: string | null
          billing_period: string | null
          statement_date: string | null
          status: string
          title: string
          total_amount_minor: number
          updated_at: string
          value_unit_type: string
          workspace_id: string
        }
        Insert: {
          asset_id?: string | null;
          account_id?: string | null
          bank_code?: string | null
          category_id?: string | null
          counterparty_id?: string | null
          created_at?: string
          currency_code?: string
          direction: string
          document_type: string
          due_date?: string | null
          fx_rate_try_minor?: number | null
          id?: string
          document_number?: string | null
          notes?: string | null
          instrument_status?: string | null
          instrument_status_changed_at?: string | null
          parent_obligation_id?: string | null
          remaining_amount_minor?: number
          service_code?: string | null
          trial_ends_on?: string | null
          billing_period?: string | null
          statement_date?: string | null
          status?: string
          title: string
          total_amount_minor: number
          updated_at?: string
          value_unit_type?: string
          workspace_id: string
        }
        Update: {
          asset_id?: string | null;
          account_id?: string | null
          bank_code?: string | null
          category_id?: string | null
          counterparty_id?: string | null
          created_at?: string
          currency_code?: string
          direction?: string
          document_type?: string
          due_date?: string | null
          fx_rate_try_minor?: number | null
          id?: string
          document_number?: string | null
          notes?: string | null
          instrument_status?: string | null
          instrument_status_changed_at?: string | null
          parent_obligation_id?: string | null
          remaining_amount_minor?: number
          service_code?: string | null
          trial_ends_on?: string | null
          billing_period?: string | null
          statement_date?: string | null
          status?: string
          title?: string
          total_amount_minor?: number
          updated_at?: string
          value_unit_type?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "obligations_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obligations_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obligations_counterparty_id_fkey"
            columns: ["counterparty_id"]
            isOneToOne: false
            referencedRelation: "counterparties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obligations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      ocr_usage: {
        Row: {
          owner_id: string
          period_month: string
          updated_at: string
          used_count: number
        }
        Insert: {
          owner_id: string
          period_month: string
          updated_at?: string
          used_count?: number
        }
        Update: {
          owner_id?: string
          period_month?: string
          updated_at?: string
          used_count?: number
        }
        Relationships: []
      }
      payments: {
        Row: {
          account_id: string | null
          amount_minor: number
          created_at: string
          fx_rate_try_minor: number | null
          id: string
          installment_id: string | null
          notes: string | null
          obligation_id: string | null
          paid_at: string
          receipt_document_id: string | null
          settled_by_obligation_id: string | null
          transaction_id: string | null
          workspace_id: string
        }
        Insert: {
          account_id?: string | null
          amount_minor: number
          created_at?: string
          fx_rate_try_minor?: number | null
          id?: string
          installment_id?: string | null
          notes?: string | null
          obligation_id?: string | null
          paid_at?: string
          receipt_document_id?: string | null
          settled_by_obligation_id?: string | null
          transaction_id?: string | null
          workspace_id: string
        }
        Update: {
          account_id?: string | null
          amount_minor?: number
          created_at?: string
          fx_rate_try_minor?: number | null
          id?: string
          installment_id?: string | null
          notes?: string | null
          obligation_id?: string | null
          paid_at?: string
          receipt_document_id?: string | null
          settled_by_obligation_id?: string | null
          transaction_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_obligation_id_fkey"
            columns: ["obligation_id"]
            isOneToOne: false
            referencedRelation: "obligations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_receipt_document_id_fkey"
            columns: ["receipt_document_id"]
            isOneToOne: false
            referencedRelation: "financial_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_limits: {
        Row: {
          advanced_reports: boolean
          audit_log: boolean
          document_archive: boolean
          face_id: boolean
          max_personal_workspaces: number
          max_team_members: number | null
          monthly_ocr_quota: number
          ocr_quota_period: string
          plan: string
          recurring_transactions: boolean
          unlimited_export: boolean
          updated_at: string
        }
        Insert: {
          advanced_reports?: boolean
          audit_log?: boolean
          document_archive?: boolean
          face_id?: boolean
          max_personal_workspaces: number
          max_team_members?: number | null
          monthly_ocr_quota: number
          ocr_quota_period?: string
          plan: string
          recurring_transactions?: boolean
          unlimited_export?: boolean
          updated_at?: string
        }
        Update: {
          advanced_reports?: boolean
          audit_log?: boolean
          document_archive?: boolean
          face_id?: boolean
          max_personal_workspaces?: number
          max_team_members?: number | null
          monthly_ocr_quota?: number
          ocr_quota_period?: string
          plan?: string
          recurring_transactions?: boolean
          unlimited_export?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          currency_code: string
          full_name: string | null
          id: string
          locale: string
          plan_grace_until: string | null
          primary_workspace_id: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          currency_code?: string
          full_name?: string | null
          id: string
          locale?: string
          plan_grace_until?: string | null
          primary_workspace_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          currency_code?: string
          full_name?: string | null
          id?: string
          locale?: string
          plan_grace_until?: string | null
          primary_workspace_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_primary_workspace_id_fkey"
            columns: ["primary_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reminders: {
        Row: {
          account_id: string | null
          created_at: string
          dismissed_at: string | null
          id: string
          kind: string
          notification_identifier: string | null
          obligation_id: string | null
          period_key: string | null
          read_at: string | null
          remind_at: string
          stage: string
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          account_id?: string | null
          created_at?: string
          dismissed_at?: string | null
          id?: string
          kind?: string
          notification_identifier?: string | null
          obligation_id?: string | null
          period_key?: string | null
          read_at?: string | null
          remind_at: string
          stage?: string
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          dismissed_at?: string | null
          id?: string
          kind?: string
          notification_identifier?: string | null
          obligation_id?: string | null
          period_key?: string | null
          read_at?: string | null
          remind_at?: string
          stage?: string
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_obligation_id_fkey"
            columns: ["obligation_id"]
            isOneToOne: false
            referencedRelation: "obligations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shopier_orders: {
        Row: {
          amount_minor: number
          billing_period: string
          created_at: string
          currency_code: string
          id: string
          owner_id: string
          payment_id: string | null
          plan: string
          status: string
          updated_at: string
        }
        Insert: {
          amount_minor: number
          billing_period: string
          created_at?: string
          currency_code?: string
          id?: string
          owner_id: string
          payment_id?: string | null
          plan: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount_minor?: number
          billing_period?: string
          created_at?: string
          currency_code?: string
          id?: string
          owner_id?: string
          payment_id?: string | null
          plan?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      shopier_processed_orders: {
        Row: {
          amount_minor: number | null
          billing_period: string | null
          buyer_email: string
          created_at: string
          matched: boolean
          order_id: string
          owner_id: string | null
          plan: string | null
          product_id: string
          raw_payload: Json | null
        }
        Insert: {
          amount_minor?: number | null
          billing_period?: string | null
          buyer_email: string
          created_at?: string
          matched?: boolean
          order_id: string
          owner_id?: string | null
          plan?: string | null
          product_id: string
          raw_payload?: Json | null
        }
        Update: {
          amount_minor?: number | null
          billing_period?: string | null
          buyer_email?: string
          created_at?: string
          matched?: boolean
          order_id?: string
          owner_id?: string | null
          plan?: string | null
          product_id?: string
          raw_payload?: Json | null
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          billing_period: string | null
          created_at: string
          current_period_end: string | null
          id: string
          owner_id: string
          plan: string
          revenuecat_app_user_id: string | null
          status: string
          store: string | null
          updated_at: string
          will_renew: boolean
        }
        Insert: {
          billing_period?: string | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          owner_id: string
          plan?: string
          revenuecat_app_user_id?: string | null
          status?: string
          store?: string | null
          updated_at?: string
          will_renew?: boolean
        }
        Update: {
          billing_period?: string | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          owner_id?: string
          plan?: string
          revenuecat_app_user_id?: string | null
          status?: string
          store?: string | null
          updated_at?: string
          will_renew?: boolean
        }
        Relationships: []
      }
      support_replies: {
        Row: {
          body: string
          created_at: string
          id: string
          message_id: string
          read_at: string | null
          sender: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          message_id: string
          read_at?: string | null
          sender: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          message_id?: string
          read_at?: string | null
          sender?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_replies_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "contact_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          asset_id: string | null;
          account_id: string
          amount_minor: number
          category_id: string | null
          counterparty_id: string | null
          created_at: string
          currency_code: string
          description: string | null
          financing_minor: number
          fx_rate_try_minor: number | null
          direction: string
          id: string
          occurred_at: string
          payment_method: string | null
          related_transaction_id: string | null
          source_obligation_id: string | null
          transfer_to_account_id: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          asset_id?: string | null;
          account_id: string
          amount_minor: number
          category_id?: string | null
          counterparty_id?: string | null
          created_at?: string
          currency_code?: string
          description?: string | null
          financing_minor?: number
          fx_rate_try_minor?: number | null
          direction: string
          id?: string
          occurred_at?: string
          payment_method?: string | null
          related_transaction_id?: string | null
          source_obligation_id?: string | null
          transfer_to_account_id?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          asset_id?: string | null;
          account_id?: string
          amount_minor?: number
          category_id?: string | null
          counterparty_id?: string | null
          created_at?: string
          currency_code?: string
          description?: string | null
          financing_minor?: number
          fx_rate_try_minor?: number | null
          direction?: string
          id?: string
          occurred_at?: string
          payment_method?: string | null
          related_transaction_id?: string | null
          source_obligation_id?: string | null
          transfer_to_account_id?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_counterparty_id_fkey"
            columns: ["counterparty_id"]
            isOneToOne: false
            referencedRelation: "counterparties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_related_transaction_id_fkey"
            columns: ["related_transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_source_obligation_id_fkey"
            columns: ["source_obligation_id"]
            isOneToOne: false
            referencedRelation: "obligations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_transfer_to_account_id_fkey"
            columns: ["transfer_to_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      value_unit_rates: {
        Row: {
          cached_at: string
          id: string
          source: string
          source_fetched_at: string | null
          try_equivalent_minor: number
          unit_code: string
          unit_type: string
        }
        Insert: {
          cached_at?: string
          id?: string
          source: string
          source_fetched_at?: string | null
          try_equivalent_minor: number
          unit_code: string
          unit_type: string
        }
        Update: {
          cached_at?: string
          id?: string
          source?: string
          source_fetched_at?: string | null
          try_equivalent_minor?: number
          unit_code?: string
          unit_type?: string
        }
        Relationships: []
      }
      waitlist_signups: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          source?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string | null
        }
        Relationships: []
      }
      workspace_invites: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          label: string | null
          max_uses: number | null
          revoked_at: string | null
          role: string
          used_count: number
          workspace_id: string
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          label?: string | null
          max_uses?: number | null
          revoked_at?: string | null
          role?: string
          used_count?: number
          workspace_id: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          label?: string | null
          max_uses?: number | null
          revoked_at?: string | null
          role?: string
          used_count?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          archived_at: string | null
          created_at: string
          default_value_unit_code: string
          id: string
          name: string
          owner_id: string
          type: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          default_value_unit_code?: string
          id?: string
          name: string
          owner_id: string
          type?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          default_value_unit_code?: string
          id?: string
          name?: string
          owner_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
asset_activity: { Row: {
transaction_id: string;
workspace_id: string;
asset_id: string;
direction: string;
description: string | null;
currency_code: string;
occurred_at: string;
amount_minor: number;
financing_minor: number;
}; Relationships: []; };


    }
    Functions: {
      android_store_version: { Args: Record<string, never>; Returns: string }
      get_workspace_entitlements: {
        Args: { p_workspace_id?: string }
        Returns: Json
      }
      reserve_workspace_ocr: {
        Args: { p_document_id: string }
        Returns: string
      }
      finish_workspace_ocr: {
        Args: { p_reservation_id: string; p_success: boolean }
        Returns: undefined
      }
      mark_instrument_bounced: {
        Args: { p_obligation_id: string }
        Returns: undefined
      }
      can_edit_workspace: {
        Args: { target_workspace_id: string }
        Returns: boolean
      }
      create_workspace_invite: {
        Args: {
          p_expires_at?: string
          p_label?: string
          p_max_uses?: number
          p_role?: string
          p_workspace_id: string
        }
        Returns: {
          code: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          label: string | null
          max_uses: number | null
          revoked_at: string | null
          role: string
          used_count: number
          workspace_id: string
        }
        SetofOptions: {
          from: "*"
          to: "workspace_invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      default_category_catalog: {
        Args: { p_workspace_type: string }
        Returns: {
          color: string
          icon: string
          kind: string
          name: string
        }[]
      }
      get_user_id_by_email: { Args: { p_email: string }; Returns: string }
      increment_ocr_usage: {
        Args: { target_owner: string; target_period: string }
        Returns: undefined
      }
      is_workspace_member: {
        Args: { target_workspace_id: string }
        Returns: boolean
      }
      is_workspace_owner: {
        Args: { target_workspace_id: string }
        Returns: boolean
      }
      list_workspace_members: {
        Args: { p_workspace_id: string }
        Returns: {
          email: string
          full_name: string
          joined_at: string
          role: string
          user_id: string
        }[]
      }
      owned_workspace_count: { Args: { p_owner: string }; Returns: number }
      plan_for_owner: { Args: { p_owner: string }; Returns: string }
      recompute_installment_progress: {
        Args: { target_installment_id: string }
        Returns: undefined
      }
      recompute_obligation_progress: {
        Args: { target_obligation_id: string }
        Returns: undefined
      }
      redeem_workspace_invite: { Args: { p_code: string }; Returns: string }
      register_push_token: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      remove_workspace_member: {
        Args: { p_user_id: string; p_workspace_id: string }
        Returns: undefined
      }
      resolve_primary_workspace: { Args: { p_owner: string }; Returns: string }
      set_primary_workspace: {
        Args: { p_workspace_id: string }
        Returns: undefined
      }
      setup_initial_workspaces: {
        Args: {
          p_base_currency?: string
          p_mode: string
          p_name?: string
          p_opening_balance_minor?: number
        }
        Returns: string
      }
      sync_plan_enforcement: {
        Args: never
        Returns: {
          grace_until: string
          locked: boolean
          over_limit: boolean
          plan: string
          primary_workspace_id: string
          team_member_limit: number
          workspace_count: number
          workspace_limit: number
        }[]
      }
      team_member_limit_for_workspace: {
        Args: { p_workspace_id: string }
        Returns: number
      }
      update_member_role: {
        Args: { p_role: string; p_user_id: string; p_workspace_id: string }
        Returns: undefined
      }
      workspace_limit_for_owner: { Args: { p_owner: string }; Returns: number }
      workspace_write_allowed: {
        Args: { p_workspace_id: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
