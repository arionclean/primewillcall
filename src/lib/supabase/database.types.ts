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
      _time_clock_test_backup_20260921: {
        Row: {
          auto_closed_at: string | null
          clock_in_at: string | null
          clock_in_kiosk_id: string | null
          clock_in_kiosk_slug: string | null
          clock_out_at: string | null
          clock_out_kiosk_id: string | null
          clock_out_kiosk_slug: string | null
          created_at: string | null
          edited_at: string | null
          employee_id: string | null
          employee_name: string | null
          id: string | null
          photo_path: string | null
          reviewed_at: string | null
          updated_at: string | null
        }
        Insert: {
          auto_closed_at?: string | null
          clock_in_at?: string | null
          clock_in_kiosk_id?: string | null
          clock_in_kiosk_slug?: string | null
          clock_out_at?: string | null
          clock_out_kiosk_id?: string | null
          clock_out_kiosk_slug?: string | null
          created_at?: string | null
          edited_at?: string | null
          employee_id?: string | null
          employee_name?: string | null
          id?: string | null
          photo_path?: string | null
          reviewed_at?: string | null
          updated_at?: string | null
        }
        Update: {
          auto_closed_at?: string | null
          clock_in_at?: string | null
          clock_in_kiosk_id?: string | null
          clock_in_kiosk_slug?: string | null
          clock_out_at?: string | null
          clock_out_kiosk_id?: string | null
          clock_out_kiosk_slug?: string | null
          created_at?: string | null
          edited_at?: string | null
          employee_id?: string | null
          employee_name?: string | null
          id?: string | null
          photo_path?: string | null
          reviewed_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      analytics_daily: {
        Row: {
          basis: string
          bookings: number
          business_id: string
          business_tour_id: string
          day: string
          kiosk_id: string | null
          pax: number
          source: string
        }
        Insert: {
          basis: string
          bookings?: number
          business_id: string
          business_tour_id: string
          day: string
          kiosk_id?: string | null
          pax?: number
          source?: string
        }
        Update: {
          basis?: string
          bookings?: number
          business_id?: string
          business_tour_id?: string
          day?: string
          kiosk_id?: string | null
          pax?: number
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_daily_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_daily_business_tour_id_fkey"
            columns: ["business_tour_id"]
            isOneToOne: false
            referencedRelation: "business_tours"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_kiosk_id: string | null
          actor_staff_id: string | null
          business_id: string | null
          changed: string[]
          employee_id: string | null
          employee_name: string | null
          entity: string
          entity_id: string | null
          id: number
          occurred_at: string
          payload: Json
          source: string
        }
        Insert: {
          action: string
          actor_kiosk_id?: string | null
          actor_staff_id?: string | null
          business_id?: string | null
          changed?: string[]
          employee_id?: string | null
          employee_name?: string | null
          entity: string
          entity_id?: string | null
          id?: number
          occurred_at?: string
          payload?: Json
          source?: string
        }
        Update: {
          action?: string
          actor_kiosk_id?: string | null
          actor_staff_id?: string | null
          business_id?: string | null
          changed?: string[]
          employee_id?: string | null
          employee_name?: string | null
          entity?: string
          entity_id?: string | null
          id?: number
          occurred_at?: string
          payload?: Json
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_kiosk_id_fkey"
            columns: ["actor_kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_actor_staff_id_fkey"
            columns: ["actor_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "kiosk_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_changes: {
        Row: {
          booking_id: string
          changed_at: string
          changed_by: string
          changes: Json
          id: number
        }
        Insert: {
          booking_id: string
          changed_at?: string
          changed_by?: string
          changes: Json
          id?: number
        }
        Update: {
          booking_id?: string
          changed_at?: string
          changed_by?: string
          changes?: Json
          id?: number
        }
        Relationships: [
          {
            foreignKeyName: "booking_changes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_source_labels: {
        Row: {
          channel: string
          label: string
          updated_at: string
        }
        Insert: {
          channel: string
          label: string
          updated_at?: string
        }
        Update: {
          channel?: string
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_source_options: {
        Row: {
          channel: string
          is_active: boolean
          sort_order: number
          updated_at: string
        }
        Insert: {
          channel: string
          is_active?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          channel?: string
          is_active?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      booking_sync_log: {
        Row: {
          action: string
          at: string
          booking_id: string | null
          error: string | null
          id: number
          internal_id: string | null
          legacy_id: string | null
          ok: boolean
          payload: Json
          source: string
        }
        Insert: {
          action: string
          at?: string
          booking_id?: string | null
          error?: string | null
          id?: number
          internal_id?: string | null
          legacy_id?: string | null
          ok: boolean
          payload: Json
          source?: string
        }
        Update: {
          action?: string
          at?: string
          booking_id?: string | null
          error?: string | null
          id?: number
          internal_id?: string | null
          legacy_id?: string | null
          ok?: boolean
          payload?: Json
          source?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          awaiting_payment: boolean
          booked_at: string | null
          business_id: string
          business_tour_id: string
          checked_in_at: string | null
          checked_in_by_staff_id: string | null
          created_at: string
          created_by_staff_id: string | null
          currency: string
          customer_id: string
          due_cents: number
          ends_at: string
          groupon_redeemed_at: string | null
          groupon_voucher_codes: string[]
          groupon_voucher_urls: string[]
          id: string
          inbound_email_id: string | null
          kiosk_employee_id: string | null
          kiosk_id: string | null
          legacy_id: string | null
          legacy_reference: string | null
          notes: string | null
          paid_at: string | null
          pax_adult: number
          pax_child: number
          pax_infant: number
          peek: boolean
          public_token: string
          source_channel: string | null
          starts_at: string
          status: Database["public"]["Enums"]["booking_status"]
          stripe_payment_intent_id: string | null
          total_cents: number
          tour_pax_breakdown: Json
          updated_at: string
          void_reason: string | null
          voided_at: string | null
          voided_by_staff_id: string | null
          voided_from_status:
            | Database["public"]["Enums"]["booking_status"]
            | null
          xano_booking_id: number | null
          xano_confirmation_token: string | null
          xano_internal_id: string | null
        }
        Insert: {
          awaiting_payment?: boolean
          booked_at?: string | null
          business_id: string
          business_tour_id: string
          checked_in_at?: string | null
          checked_in_by_staff_id?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          currency?: string
          customer_id: string
          due_cents?: number
          ends_at: string
          groupon_redeemed_at?: string | null
          groupon_voucher_codes?: string[]
          groupon_voucher_urls?: string[]
          id?: string
          inbound_email_id?: string | null
          kiosk_employee_id?: string | null
          kiosk_id?: string | null
          legacy_id?: string | null
          legacy_reference?: string | null
          notes?: string | null
          paid_at?: string | null
          pax_adult?: number
          pax_child?: number
          pax_infant?: number
          peek?: boolean
          public_token?: string
          source_channel?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["booking_status"]
          stripe_payment_intent_id?: string | null
          total_cents: number
          tour_pax_breakdown?: Json
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_staff_id?: string | null
          voided_from_status?:
            | Database["public"]["Enums"]["booking_status"]
            | null
          xano_booking_id?: number | null
          xano_confirmation_token?: string | null
          xano_internal_id?: string | null
        }
        Update: {
          awaiting_payment?: boolean
          booked_at?: string | null
          business_id?: string
          business_tour_id?: string
          checked_in_at?: string | null
          checked_in_by_staff_id?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          currency?: string
          customer_id?: string
          due_cents?: number
          ends_at?: string
          groupon_redeemed_at?: string | null
          groupon_voucher_codes?: string[]
          groupon_voucher_urls?: string[]
          id?: string
          inbound_email_id?: string | null
          kiosk_employee_id?: string | null
          kiosk_id?: string | null
          legacy_id?: string | null
          legacy_reference?: string | null
          notes?: string | null
          paid_at?: string | null
          pax_adult?: number
          pax_child?: number
          pax_infant?: number
          peek?: boolean
          public_token?: string
          source_channel?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["booking_status"]
          stripe_payment_intent_id?: string | null
          total_cents?: number
          tour_pax_breakdown?: Json
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_staff_id?: string | null
          voided_from_status?:
            | Database["public"]["Enums"]["booking_status"]
            | null
          xano_booking_id?: number | null
          xano_confirmation_token?: string | null
          xano_internal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_business_tour_id_fkey"
            columns: ["business_tour_id"]
            isOneToOne: false
            referencedRelation: "business_tours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_checked_in_by_staff_id_fkey"
            columns: ["checked_in_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_created_by_staff_id_fkey"
            columns: ["created_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_inbound_email_id_fkey"
            columns: ["inbound_email_id"]
            isOneToOne: false
            referencedRelation: "inbound_emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_kiosk_employee_id_fkey"
            columns: ["kiosk_employee_id"]
            isOneToOne: false
            referencedRelation: "kiosk_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_kiosk_id_fkey"
            columns: ["kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_voided_by_staff_id_fkey"
            columns: ["voided_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings_legacy_raw: {
        Row: {
          id: number
          imported_at: string
          row: Json
        }
        Insert: {
          id?: never
          imported_at?: string
          row: Json
        }
        Update: {
          id?: never
          imported_at?: string
          row?: Json
        }
        Relationships: []
      }
      business_tours: {
        Row: {
          business_id: string
          created_at: string
          groupon_fee_cents: number | null
          id: string
          is_active: boolean
          legacy_product_id: string | null
          name: string
          tour_id: string
          updated_at: string
        }
        Insert: {
          business_id: string
          created_at?: string
          groupon_fee_cents?: number | null
          id?: string
          is_active?: boolean
          legacy_product_id?: string | null
          name: string
          tour_id: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          groupon_fee_cents?: number | null
          id?: string
          is_active?: boolean
          legacy_product_id?: string | null
          name?: string
          tour_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_tours_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_tours_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          address: string | null
          contact_email: string | null
          created_at: string
          google_review_url: string | null
          groupon_merchant_names: string[]
          id: string
          legacy_company_id: string | null
          logo_url: string | null
          name: string
          phone: string | null
          slug: string
          stripe_account_id: string | null
          stripe_account_id_legacy: string[]
          stripe_account_id_pending: string | null
          stripe_account_synced_at: string | null
          stripe_charges_enabled: boolean
          stripe_details_submitted: boolean
          stripe_fees_payer: string | null
          stripe_payouts_enabled: boolean
          stripe_requirements_due: number
          timezone: string
          updated_at: string
          whatsapp_number: string | null
        }
        Insert: {
          address?: string | null
          contact_email?: string | null
          created_at?: string
          google_review_url?: string | null
          groupon_merchant_names?: string[]
          id?: string
          legacy_company_id?: string | null
          logo_url?: string | null
          name: string
          phone?: string | null
          slug: string
          stripe_account_id?: string | null
          stripe_account_id_legacy?: string[]
          stripe_account_id_pending?: string | null
          stripe_account_synced_at?: string | null
          stripe_charges_enabled?: boolean
          stripe_details_submitted?: boolean
          stripe_fees_payer?: string | null
          stripe_payouts_enabled?: boolean
          stripe_requirements_due?: number
          timezone?: string
          updated_at?: string
          whatsapp_number?: string | null
        }
        Update: {
          address?: string | null
          contact_email?: string | null
          created_at?: string
          google_review_url?: string | null
          groupon_merchant_names?: string[]
          id?: string
          legacy_company_id?: string | null
          logo_url?: string | null
          name?: string
          phone?: string | null
          slug?: string
          stripe_account_id?: string | null
          stripe_account_id_legacy?: string[]
          stripe_account_id_pending?: string | null
          stripe_account_synced_at?: string | null
          stripe_charges_enabled?: boolean
          stripe_details_submitted?: boolean
          stripe_fees_payer?: string | null
          stripe_payouts_enabled?: boolean
          stripe_requirements_due?: number
          timezone?: string
          updated_at?: string
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      capacity_alert_log: {
        Row: {
          alert_id: string
          created_at: string
          emails_sent: number
          id: string
          seats: number
          sms_sent: number
          starts_at: string
          threshold_pax: number
        }
        Insert: {
          alert_id: string
          created_at?: string
          emails_sent?: number
          id?: string
          seats: number
          sms_sent?: number
          starts_at: string
          threshold_pax: number
        }
        Update: {
          alert_id?: string
          created_at?: string
          emails_sent?: number
          id?: string
          seats?: number
          sms_sent?: number
          starts_at?: string
          threshold_pax?: number
        }
        Relationships: [
          {
            foreignKeyName: "capacity_alert_log_alert_id_fkey"
            columns: ["alert_id"]
            isOneToOne: false
            referencedRelation: "capacity_alerts"
            referencedColumns: ["id"]
          },
        ]
      }
      capacity_alert_tours: {
        Row: {
          alert_id: string
          tour_id: string
        }
        Insert: {
          alert_id: string
          tour_id: string
        }
        Update: {
          alert_id?: string
          tour_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "capacity_alert_tours_alert_id_fkey"
            columns: ["alert_id"]
            isOneToOne: false
            referencedRelation: "capacity_alerts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capacity_alert_tours_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      capacity_alerts: {
        Row: {
          created_at: string
          emails: string[]
          id: string
          is_active: boolean
          name: string
          phones: string[]
          threshold_pax: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          emails?: string[]
          id?: string
          is_active?: boolean
          name: string
          phones?: string[]
          threshold_pax: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          emails?: string[]
          id?: string
          is_active?: boolean
          name?: string
          phones?: string[]
          threshold_pax?: number
          updated_at?: string
        }
        Relationships: []
      }
      cash_sales: {
        Row: {
          amount_cents: number
          amount_refunded_cents: number
          booking_id: string | null
          booking_ref: string | null
          business_id: string
          created_at: string
          dedup_key: string | null
          employee_id: string | null
          id: string
          kiosk_id: string | null
          kiosk_slug: string | null
          kiosk_slug_original: string | null
          product: string | null
          refunded_at: string | null
          refunded_by: string | null
          source: string
          source_moved_at: string | null
          source_moved_by: string | null
          status: string
          type: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount_cents?: number
          amount_refunded_cents?: number
          booking_id?: string | null
          booking_ref?: string | null
          business_id: string
          created_at?: string
          dedup_key?: string | null
          employee_id?: string | null
          id?: string
          kiosk_id?: string | null
          kiosk_slug?: string | null
          kiosk_slug_original?: string | null
          product?: string | null
          refunded_at?: string | null
          refunded_by?: string | null
          source?: string
          source_moved_at?: string | null
          source_moved_by?: string | null
          status?: string
          type?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_cents?: number
          amount_refunded_cents?: number
          booking_id?: string | null
          booking_ref?: string | null
          business_id?: string
          created_at?: string
          dedup_key?: string | null
          employee_id?: string | null
          id?: string
          kiosk_id?: string | null
          kiosk_slug?: string | null
          kiosk_slug_original?: string | null
          product?: string | null
          refunded_at?: string | null
          refunded_by?: string | null
          source?: string
          source_moved_at?: string | null
          source_moved_by?: string | null
          status?: string
          type?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_sales_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sales_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sales_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "kiosk_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sales_kiosk_id_fkey"
            columns: ["kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sales_refunded_by_fkey"
            columns: ["refunded_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sales_source_moved_by_fkey"
            columns: ["source_moved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sales_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          business_id: string
          created_at: string
          dedup_key: string | null
          email: string | null
          full_name: string
          id: string
          legacy_source: string | null
          notes: string | null
          phone: string | null
          phone_last10: string | null
          stripe_customer_id: string | null
          updated_at: string
        }
        Insert: {
          business_id: string
          created_at?: string
          dedup_key?: string | null
          email?: string | null
          full_name: string
          id?: string
          legacy_source?: string | null
          notes?: string | null
          phone?: string | null
          phone_last10?: string | null
          stripe_customer_id?: string | null
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          dedup_key?: string | null
          email?: string | null
          full_name?: string
          id?: string
          legacy_source?: string | null
          notes?: string | null
          phone?: string | null
          phone_last10?: string | null
          stripe_customer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      email_match_queue: {
        Row: {
          ai_confidence: string | null
          ai_confidence_score: number | null
          booking_channel: string | null
          business_id: string | null
          created_at: string
          id: string
          legacy_company_id: string | null
          original_product_name: string | null
          parsed: Json | null
          reason: string
          resolved_at: string | null
          resolved_by_staff_id: string | null
          resolved_tour_id: string | null
          status: string
          suggested_tour_id: string | null
          supplier: string | null
        }
        Insert: {
          ai_confidence?: string | null
          ai_confidence_score?: number | null
          booking_channel?: string | null
          business_id?: string | null
          created_at?: string
          id?: string
          legacy_company_id?: string | null
          original_product_name?: string | null
          parsed?: Json | null
          reason: string
          resolved_at?: string | null
          resolved_by_staff_id?: string | null
          resolved_tour_id?: string | null
          status?: string
          suggested_tour_id?: string | null
          supplier?: string | null
        }
        Update: {
          ai_confidence?: string | null
          ai_confidence_score?: number | null
          booking_channel?: string | null
          business_id?: string | null
          created_at?: string
          id?: string
          legacy_company_id?: string | null
          original_product_name?: string | null
          parsed?: Json | null
          reason?: string
          resolved_at?: string | null
          resolved_by_staff_id?: string | null
          resolved_tour_id?: string | null
          status?: string
          suggested_tour_id?: string | null
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_match_queue_ai_suggested_tour_id_fkey"
            columns: ["suggested_tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_match_queue_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_match_queue_resolved_by_staff_id_fkey"
            columns: ["resolved_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_match_queue_resolved_tour_id_fkey"
            columns: ["resolved_tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      gp_shadow_runs: {
        Row: {
          created_at: string
          error: string | null
          fee_matches: boolean | null
          id: string
          ours_business_tour_id: string | null
          ours_fee_cents: number | null
          ours_match_method: string | null
          ours_merchant_seen: boolean | null
          ours_ms: number | null
          ours_passengers: number | null
          ours_product: string | null
          ours_reason: string | null
          ours_voucher_code: string | null
          passengers_match: boolean | null
          review_note: string | null
          reviewed_at: string | null
          source: string
          verdict: string
          voucher_image_path: string | null
          xano_fee_cents: number | null
          xano_image_url: string | null
          xano_match_score: number | null
          xano_passengers: number | null
          xano_product: string | null
          xano_ref: string | null
          xano_voucher_code: string | null
        }
        Insert: {
          created_at?: string
          error?: string | null
          fee_matches?: boolean | null
          id?: string
          ours_business_tour_id?: string | null
          ours_fee_cents?: number | null
          ours_match_method?: string | null
          ours_merchant_seen?: boolean | null
          ours_ms?: number | null
          ours_passengers?: number | null
          ours_product?: string | null
          ours_reason?: string | null
          ours_voucher_code?: string | null
          passengers_match?: boolean | null
          review_note?: string | null
          reviewed_at?: string | null
          source?: string
          verdict: string
          voucher_image_path?: string | null
          xano_fee_cents?: number | null
          xano_image_url?: string | null
          xano_match_score?: number | null
          xano_passengers?: number | null
          xano_product?: string | null
          xano_ref?: string | null
          xano_voucher_code?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          fee_matches?: boolean | null
          id?: string
          ours_business_tour_id?: string | null
          ours_fee_cents?: number | null
          ours_match_method?: string | null
          ours_merchant_seen?: boolean | null
          ours_ms?: number | null
          ours_passengers?: number | null
          ours_product?: string | null
          ours_reason?: string | null
          ours_voucher_code?: string | null
          passengers_match?: boolean | null
          review_note?: string | null
          reviewed_at?: string | null
          source?: string
          verdict?: string
          voucher_image_path?: string | null
          xano_fee_cents?: number | null
          xano_image_url?: string | null
          xano_match_score?: number | null
          xano_passengers?: number | null
          xano_product?: string | null
          xano_ref?: string | null
          xano_voucher_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gp_shadow_runs_ours_business_tour_id_fkey"
            columns: ["ours_business_tour_id"]
            isOneToOne: false
            referencedRelation: "business_tours"
            referencedColumns: ["id"]
          },
        ]
      }
      inbound_email_settings: {
        Row: {
          alerts_enabled: boolean
          id: boolean
          last_silence_alert_at: string | null
          max_attempts: number
          quiet_from_hour: number
          quiet_to_hour: number
          silence_minutes: number
          updated_at: string
        }
        Insert: {
          alerts_enabled?: boolean
          id?: boolean
          last_silence_alert_at?: string | null
          max_attempts?: number
          quiet_from_hour?: number
          quiet_to_hour?: number
          silence_minutes?: number
          updated_at?: string
        }
        Update: {
          alerts_enabled?: boolean
          id?: boolean
          last_silence_alert_at?: string | null
          max_attempts?: number
          quiet_from_hour?: number
          quiet_to_hour?: number
          silence_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      inbound_emails: {
        Row: {
          alert_sent_at: string | null
          attempts: number
          booking_id: string | null
          business_tour_id: string | null
          created_at: string
          error: string | null
          from_address: string | null
          id: string
          ignored_at: string | null
          ignored_by: string | null
          last_attempt_at: string | null
          legacy_company_id: string | null
          match_queue_id: string | null
          provider: string
          provider_email_id: string
          raw_text: string | null
          received_at: string
          status: string
          steps: Json
          subject: string | null
          to_addresses: string[]
          updated_at: string
          warnings: string[]
        }
        Insert: {
          alert_sent_at?: string | null
          attempts?: number
          booking_id?: string | null
          business_tour_id?: string | null
          created_at?: string
          error?: string | null
          from_address?: string | null
          id?: string
          ignored_at?: string | null
          ignored_by?: string | null
          last_attempt_at?: string | null
          legacy_company_id?: string | null
          match_queue_id?: string | null
          provider?: string
          provider_email_id: string
          raw_text?: string | null
          received_at?: string
          status?: string
          steps?: Json
          subject?: string | null
          to_addresses?: string[]
          updated_at?: string
          warnings?: string[]
        }
        Update: {
          alert_sent_at?: string | null
          attempts?: number
          booking_id?: string | null
          business_tour_id?: string | null
          created_at?: string
          error?: string | null
          from_address?: string | null
          id?: string
          ignored_at?: string | null
          ignored_by?: string | null
          last_attempt_at?: string | null
          legacy_company_id?: string | null
          match_queue_id?: string | null
          provider?: string
          provider_email_id?: string
          raw_text?: string | null
          received_at?: string
          status?: string
          steps?: Json
          subject?: string | null
          to_addresses?: string[]
          updated_at?: string
          warnings?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "inbound_emails_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbound_emails_business_tour_id_fkey"
            columns: ["business_tour_id"]
            isOneToOne: false
            referencedRelation: "business_tours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbound_emails_ignored_by_fkey"
            columns: ["ignored_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      kiosk_closings: {
        Row: {
          app_build: string | null
          business_date: string
          business_id: string | null
          card_cents: number
          card_count: number
          cash_cents: number | null
          cash_cents_corrected: number | null
          cash_count: number
          closed_at: string
          closed_by_name: string | null
          commission_cents: number | null
          commission_cents_corrected: number | null
          corrected_at: string | null
          corrected_by: string | null
          correction_note: string | null
          created_at: string
          date_label: string | null
          device_id: string | null
          emailed: boolean
          emailed_to: string | null
          employee_id: string | null
          entered_manually: boolean
          id: string
          kiosk_id: string
          kiosk_slug: string
          printed_at: string | null
          products: Json
          reviewed_at: string | null
          reviewed_by: string | null
          sales_count: number
          total_cash_cents: number | null
          total_cents: number
          updated_at: string
        }
        Insert: {
          app_build?: string | null
          business_date: string
          business_id?: string | null
          card_cents?: number
          card_count?: number
          cash_cents?: number | null
          cash_cents_corrected?: number | null
          cash_count?: number
          closed_at?: string
          closed_by_name?: string | null
          commission_cents?: number | null
          commission_cents_corrected?: number | null
          corrected_at?: string | null
          corrected_by?: string | null
          correction_note?: string | null
          created_at?: string
          date_label?: string | null
          device_id?: string | null
          emailed?: boolean
          emailed_to?: string | null
          employee_id?: string | null
          entered_manually?: boolean
          id?: string
          kiosk_id: string
          kiosk_slug: string
          printed_at?: string | null
          products?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          sales_count?: number
          total_cash_cents?: number | null
          total_cents?: number
          updated_at?: string
        }
        Update: {
          app_build?: string | null
          business_date?: string
          business_id?: string | null
          card_cents?: number
          card_count?: number
          cash_cents?: number | null
          cash_cents_corrected?: number | null
          cash_count?: number
          closed_at?: string
          closed_by_name?: string | null
          commission_cents?: number | null
          commission_cents_corrected?: number | null
          corrected_at?: string | null
          corrected_by?: string | null
          correction_note?: string | null
          created_at?: string
          date_label?: string | null
          device_id?: string | null
          emailed?: boolean
          emailed_to?: string | null
          employee_id?: string | null
          entered_manually?: boolean
          id?: string
          kiosk_id?: string
          kiosk_slug?: string
          printed_at?: string | null
          products?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          sales_count?: number
          total_cash_cents?: number | null
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kiosk_closings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_closings_corrected_by_fkey"
            columns: ["corrected_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_closings_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "kiosk_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_closings_kiosk_id_fkey"
            columns: ["kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_closings_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      kiosk_employees: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          last_seen_at: string | null
          last_seen_kiosk: string | null
          name: string
          pin_hash: string
          pin_salt: string
          staff_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_seen_at?: string | null
          last_seen_kiosk?: string | null
          name: string
          pin_hash: string
          pin_salt: string
          staff_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_seen_at?: string | null
          last_seen_kiosk?: string | null
          name?: string
          pin_hash?: string
          pin_salt?: string
          staff_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kiosk_employees_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: true
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      kiosk_events: {
        Row: {
          app_build: string | null
          at: string
          business_id: string | null
          client_at: string | null
          device_id: string | null
          employee_id: string | null
          employee_name: string | null
          event: string
          id: number
          kiosk_id: string | null
          kiosk_slug: string | null
          level: string
          payload: Json
          ref: string | null
        }
        Insert: {
          app_build?: string | null
          at?: string
          business_id?: string | null
          client_at?: string | null
          device_id?: string | null
          employee_id?: string | null
          employee_name?: string | null
          event: string
          id?: never
          kiosk_id?: string | null
          kiosk_slug?: string | null
          level?: string
          payload?: Json
          ref?: string | null
        }
        Update: {
          app_build?: string | null
          at?: string
          business_id?: string | null
          client_at?: string | null
          device_id?: string | null
          employee_id?: string | null
          employee_name?: string | null
          event?: string
          id?: never
          kiosk_id?: string | null
          kiosk_slug?: string | null
          level?: string
          payload?: Json
          ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kiosk_events_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "kiosk_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_events_kiosk_id_fkey"
            columns: ["kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
        ]
      }
      kiosk_sales: {
        Row: {
          amount_cents: number
          app_build: string | null
          booking_id: string | null
          business_id: string
          cash_sale_id: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          customer_name: string | null
          device_id: string | null
          employee_id: string | null
          id: string
          kiosk_id: string
          kiosk_slug: string
          paid_at: string | null
          payment_intent_id: string | null
          product: string | null
          ref: string
          status: string
          stripe_account_id: string | null
          tablet_acked_at: string | null
          type: string
          updated_at: string
          xano_booking_attempted_at: string | null
          xano_booking_id: string | null
          xano_error: string | null
          xano_mirror_claimed_at: string | null
          xano_mirrored_at: string | null
          xano_payload: Json
          xano_payment_qr: string | null
        }
        Insert: {
          amount_cents: number
          app_build?: string | null
          booking_id?: string | null
          business_id: string
          cash_sale_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          customer_name?: string | null
          device_id?: string | null
          employee_id?: string | null
          id?: string
          kiosk_id: string
          kiosk_slug: string
          paid_at?: string | null
          payment_intent_id?: string | null
          product?: string | null
          ref: string
          status?: string
          stripe_account_id?: string | null
          tablet_acked_at?: string | null
          type?: string
          updated_at?: string
          xano_booking_attempted_at?: string | null
          xano_booking_id?: string | null
          xano_error?: string | null
          xano_mirror_claimed_at?: string | null
          xano_mirrored_at?: string | null
          xano_payload?: Json
          xano_payment_qr?: string | null
        }
        Update: {
          amount_cents?: number
          app_build?: string | null
          booking_id?: string | null
          business_id?: string
          cash_sale_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          customer_name?: string | null
          device_id?: string | null
          employee_id?: string | null
          id?: string
          kiosk_id?: string
          kiosk_slug?: string
          paid_at?: string | null
          payment_intent_id?: string | null
          product?: string | null
          ref?: string
          status?: string
          stripe_account_id?: string | null
          tablet_acked_at?: string | null
          type?: string
          updated_at?: string
          xano_booking_attempted_at?: string | null
          xano_booking_id?: string | null
          xano_error?: string | null
          xano_mirror_claimed_at?: string | null
          xano_mirrored_at?: string | null
          xano_payload?: Json
          xano_payment_qr?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kiosk_sales_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_sales_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_sales_cash_sale_id_fkey"
            columns: ["cash_sale_id"]
            isOneToOne: false
            referencedRelation: "cash_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_sales_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "kiosk_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_sales_kiosk_id_fkey"
            columns: ["kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
        ]
      }
      kiosk_terminal_locations: {
        Row: {
          created_at: string
          kiosk_id: string
          location_id: string
          stripe_account_id: string
        }
        Insert: {
          created_at?: string
          kiosk_id: string
          location_id: string
          stripe_account_id: string
        }
        Update: {
          created_at?: string
          kiosk_id?: string
          location_id?: string
          stripe_account_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kiosk_terminal_locations_kiosk_id_fkey"
            columns: ["kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
        ]
      }
      kiosk_tours: {
        Row: {
          created_at: string
          kiosk_id: string
          tour_id: string
        }
        Insert: {
          created_at?: string
          kiosk_id: string
          tour_id: string
        }
        Update: {
          created_at?: string
          kiosk_id?: string
          tour_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kiosk_tours_kiosk_id_fkey"
            columns: ["kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_tours_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      kiosks: {
        Row: {
          business_id: string | null
          can_create_bookings: boolean
          card_flow: string
          closing_report_email: string | null
          commission_from_cents: number
          commission_step_cents: number | null
          created_at: string
          edge_region: string | null
          id: string
          last_seen_at: string | null
          name: string
          pairing_code: string
          pin_idle_lock_seconds: number
          pin_on_sale: boolean
          pin_required: boolean
          read_source: string
          reader_block_battery_pct: number
          reader_low_battery_pct: number
          revoked_at: string | null
          sale_settle: string
          simulated: boolean
          slug: string | null
          status: Database["public"]["Enums"]["kiosk_status"]
          stripe_account_id: string | null
          terminal_location_id: string | null
          time_clock: boolean
          updated_at: string
          xano_company_id: string | null
          xano_kiosk_id: string | null
        }
        Insert: {
          business_id?: string | null
          can_create_bookings?: boolean
          card_flow?: string
          closing_report_email?: string | null
          commission_from_cents?: number
          commission_step_cents?: number | null
          created_at?: string
          edge_region?: string | null
          id?: string
          last_seen_at?: string | null
          name: string
          pairing_code: string
          pin_idle_lock_seconds?: number
          pin_on_sale?: boolean
          pin_required?: boolean
          read_source?: string
          reader_block_battery_pct?: number
          reader_low_battery_pct?: number
          revoked_at?: string | null
          sale_settle?: string
          simulated?: boolean
          slug?: string | null
          status?: Database["public"]["Enums"]["kiosk_status"]
          stripe_account_id?: string | null
          terminal_location_id?: string | null
          time_clock?: boolean
          updated_at?: string
          xano_company_id?: string | null
          xano_kiosk_id?: string | null
        }
        Update: {
          business_id?: string | null
          can_create_bookings?: boolean
          card_flow?: string
          closing_report_email?: string | null
          commission_from_cents?: number
          commission_step_cents?: number | null
          created_at?: string
          edge_region?: string | null
          id?: string
          last_seen_at?: string | null
          name?: string
          pairing_code?: string
          pin_idle_lock_seconds?: number
          pin_on_sale?: boolean
          pin_required?: boolean
          read_source?: string
          reader_block_battery_pct?: number
          reader_low_battery_pct?: number
          revoked_at?: string | null
          sale_settle?: string
          simulated?: boolean
          slug?: string | null
          status?: Database["public"]["Enums"]["kiosk_status"]
          stripe_account_id?: string | null
          terminal_location_id?: string | null
          time_clock?: boolean
          updated_at?: string
          xano_company_id?: string | null
          xano_kiosk_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kiosks_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      messaging_alerts: {
        Row: {
          created_at: string
          detail: Json | null
          id: string
          kind: string
          notified: boolean
          queued_remaining: number | null
          sent_last_hour: number | null
        }
        Insert: {
          created_at?: string
          detail?: Json | null
          id?: string
          kind?: string
          notified?: boolean
          queued_remaining?: number | null
          sent_last_hour?: number | null
        }
        Update: {
          created_at?: string
          detail?: Json | null
          id?: string
          kind?: string
          notified?: boolean
          queued_remaining?: number | null
          sent_last_hour?: number | null
        }
        Relationships: []
      }
      messaging_rules: {
        Row: {
          automation_id: string
          body: string | null
          business_tour_ids: string[] | null
          channel: string
          created_at: string
          delay_minutes: number
          id: string
          is_active: boolean
          name: string
          only_first_contact: boolean
          trigger_event: string
          updated_at: string
          whatsapp_content_sid: string | null
          whatsapp_variables: Json | null
        }
        Insert: {
          automation_id?: string
          body?: string | null
          business_tour_ids?: string[] | null
          channel: string
          created_at?: string
          delay_minutes?: number
          id?: string
          is_active?: boolean
          name: string
          only_first_contact?: boolean
          trigger_event?: string
          updated_at?: string
          whatsapp_content_sid?: string | null
          whatsapp_variables?: Json | null
        }
        Update: {
          automation_id?: string
          body?: string | null
          business_tour_ids?: string[] | null
          channel?: string
          created_at?: string
          delay_minutes?: number
          id?: string
          is_active?: boolean
          name?: string
          only_first_contact?: boolean
          trigger_event?: string
          updated_at?: string
          whatsapp_content_sid?: string | null
          whatsapp_variables?: Json | null
        }
        Relationships: []
      }
      messaging_settings: {
        Row: {
          alert_email: string | null
          alert_email_from: string
          alert_last_sent_at: string | null
          alert_phone: string | null
          automations_enabled: boolean
          booking_link_base: string
          id: boolean
          review_ask_delay_hours: number
          review_ask_lookback_hours: number
          review_automation_enabled: boolean
          review_reminder_hours: number
          slot_alerts_enabled: boolean
          sms_hourly_cap: number
          updated_at: string
        }
        Insert: {
          alert_email?: string | null
          alert_email_from?: string
          alert_last_sent_at?: string | null
          alert_phone?: string | null
          automations_enabled?: boolean
          booking_link_base?: string
          id?: boolean
          review_ask_delay_hours?: number
          review_ask_lookback_hours?: number
          review_automation_enabled?: boolean
          review_reminder_hours?: number
          slot_alerts_enabled?: boolean
          sms_hourly_cap?: number
          updated_at?: string
        }
        Update: {
          alert_email?: string | null
          alert_email_from?: string
          alert_last_sent_at?: string | null
          alert_phone?: string | null
          automations_enabled?: boolean
          booking_link_base?: string
          id?: boolean
          review_ask_delay_hours?: number
          review_ask_lookback_hours?: number
          review_automation_enabled?: boolean
          review_reminder_hours?: number
          slot_alerts_enabled?: boolean
          sms_hourly_cap?: number
          updated_at?: string
        }
        Relationships: []
      }
      reviews: {
        Row: {
          asked_at: string | null
          booking_id: string | null
          business_id: string
          cancel_reason: string | null
          cancelled_at: string | null
          comment: string | null
          created_at: string
          customer_id: string | null
          id: string
          link_clicked_at: string | null
          link_sent_at: string | null
          rating: number | null
          reask_sent_at: string | null
          responded_at: string | null
          source: string
          token: string
          updated_at: string
        }
        Insert: {
          asked_at?: string | null
          booking_id?: string | null
          business_id: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          comment?: string | null
          created_at?: string
          customer_id?: string | null
          id?: string
          link_clicked_at?: string | null
          link_sent_at?: string | null
          rating?: number | null
          reask_sent_at?: string | null
          responded_at?: string | null
          source?: string
          token?: string
          updated_at?: string
        }
        Update: {
          asked_at?: string | null
          booking_id?: string | null
          business_id?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          comment?: string | null
          created_at?: string
          customer_id?: string | null
          id?: string
          link_clicked_at?: string | null
          link_sent_at?: string | null
          rating?: number | null
          reask_sent_at?: string | null
          responded_at?: string | null
          source?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_messages: {
        Row: {
          attempts: number
          body: string | null
          booking_id: string | null
          business_id: string | null
          channel: string
          created_at: string
          customer_id: string | null
          id: string
          last_error: string | null
          provider_sid: string | null
          rule_id: string | null
          send_at: string
          sent_at: string | null
          status: string
          tag: string | null
          to_phone: string
          updated_at: string
          whatsapp_content_sid: string | null
          whatsapp_variables: Json | null
        }
        Insert: {
          attempts?: number
          body?: string | null
          booking_id?: string | null
          business_id?: string | null
          channel: string
          created_at?: string
          customer_id?: string | null
          id?: string
          last_error?: string | null
          provider_sid?: string | null
          rule_id?: string | null
          send_at: string
          sent_at?: string | null
          status?: string
          tag?: string | null
          to_phone: string
          updated_at?: string
          whatsapp_content_sid?: string | null
          whatsapp_variables?: Json | null
        }
        Update: {
          attempts?: number
          body?: string | null
          booking_id?: string | null
          business_id?: string | null
          channel?: string
          created_at?: string
          customer_id?: string | null
          id?: string
          last_error?: string | null
          provider_sid?: string | null
          rule_id?: string | null
          send_at?: string
          sent_at?: string | null
          status?: string
          tag?: string | null
          to_phone?: string
          updated_at?: string
          whatsapp_content_sid?: string | null
          whatsapp_variables?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_messages_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "messaging_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_messages: {
        Row: {
          body: string
          booking_id: string | null
          business_id: string | null
          created_at: string
          customer_id: string | null
          direction: Database["public"]["Enums"]["sms_direction"]
          error: string | null
          from_phone: string
          id: string
          sent_by_staff_id: string | null
          status: string | null
          tag: string | null
          to_phone: string
          twilio_sid: string | null
        }
        Insert: {
          body: string
          booking_id?: string | null
          business_id?: string | null
          created_at?: string
          customer_id?: string | null
          direction: Database["public"]["Enums"]["sms_direction"]
          error?: string | null
          from_phone: string
          id?: string
          sent_by_staff_id?: string | null
          status?: string | null
          tag?: string | null
          to_phone: string
          twilio_sid?: string | null
        }
        Update: {
          body?: string
          booking_id?: string | null
          business_id?: string | null
          created_at?: string
          customer_id?: string | null
          direction?: Database["public"]["Enums"]["sms_direction"]
          error?: string | null
          from_phone?: string
          id?: string
          sent_by_staff_id?: string | null
          status?: string | null
          tag?: string | null
          to_phone?: string
          twilio_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sms_messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_messages_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_messages_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_messages_sent_by_staff_id_fkey"
            columns: ["sent_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_opt_outs: {
        Row: {
          created_at: string
          opted_out: boolean
          phone_number: string
          reason: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          opted_out?: boolean
          phone_number: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          opted_out?: boolean
          phone_number?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      staff: {
        Row: {
          business_id: string | null
          can_add_to_peek: boolean
          can_check_in: boolean
          can_create_bookings: boolean
          can_edit_bookings: boolean
          can_manage_sales: boolean
          can_manage_team: boolean
          can_redeem_groupon: boolean
          can_use_caja: boolean
          can_view_attachments: boolean
          can_view_details: boolean
          can_view_payments: boolean
          can_void_bookings: boolean
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          kiosk_slug: string | null
          phone: string | null
          pin_required: boolean
          role: Database["public"]["Enums"]["staff_role"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          business_id?: string | null
          can_add_to_peek?: boolean
          can_check_in?: boolean
          can_create_bookings?: boolean
          can_edit_bookings?: boolean
          can_manage_sales?: boolean
          can_manage_team?: boolean
          can_redeem_groupon?: boolean
          can_use_caja?: boolean
          can_view_attachments?: boolean
          can_view_details?: boolean
          can_view_payments?: boolean
          can_void_bookings?: boolean
          created_at?: string
          email: string
          full_name: string
          id?: string
          is_active?: boolean
          kiosk_slug?: string | null
          phone?: string | null
          pin_required?: boolean
          role: Database["public"]["Enums"]["staff_role"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          business_id?: string | null
          can_add_to_peek?: boolean
          can_check_in?: boolean
          can_create_bookings?: boolean
          can_edit_bookings?: boolean
          can_manage_sales?: boolean
          can_manage_team?: boolean
          can_redeem_groupon?: boolean
          can_use_caja?: boolean
          can_view_attachments?: boolean
          can_view_details?: boolean
          can_view_payments?: boolean
          can_void_bookings?: boolean
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          kiosk_slug?: string | null
          phone?: string | null
          pin_required?: boolean
          role?: Database["public"]["Enums"]["staff_role"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_tours: {
        Row: {
          created_at: string
          staff_id: string
          tour_id: string
        }
        Insert: {
          created_at?: string
          staff_id: string
          tour_id: string
        }
        Update: {
          created_at?: string
          staff_id?: string
          tour_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_tours_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_tours_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_disputes: {
        Row: {
          amount: number
          booking_id: string | null
          bucket: string | null
          business_id: string | null
          card_brand: string | null
          charge_id: string | null
          connected_account_id: string
          created_at: string
          currency: string
          customer_name: string | null
          evidence_due_by: string | null
          evidence_past_due: boolean
          has_evidence: boolean
          id: string
          is_charge_refundable: boolean
          livemode: boolean
          network_reason_code: string | null
          reason: string
          status: string
          stripe_created: string
          stripe_dispute_id: string
          submission_count: number
          transaction_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          booking_id?: string | null
          bucket?: never
          business_id?: string | null
          card_brand?: string | null
          charge_id?: string | null
          connected_account_id: string
          created_at?: string
          currency?: string
          customer_name?: string | null
          evidence_due_by?: string | null
          evidence_past_due?: boolean
          has_evidence?: boolean
          id?: string
          is_charge_refundable?: boolean
          livemode?: boolean
          network_reason_code?: string | null
          reason: string
          status: string
          stripe_created: string
          stripe_dispute_id: string
          submission_count?: number
          transaction_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          booking_id?: string | null
          bucket?: never
          business_id?: string | null
          card_brand?: string | null
          charge_id?: string | null
          connected_account_id?: string
          created_at?: string
          currency?: string
          customer_name?: string | null
          evidence_due_by?: string | null
          evidence_past_due?: boolean
          has_evidence?: boolean
          id?: string
          is_charge_refundable?: boolean
          livemode?: boolean
          network_reason_code?: string | null
          reason?: string
          status?: string
          stripe_created?: string
          stripe_dispute_id?: string
          submission_count?: number
          transaction_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_disputes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_disputes_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_disputes_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "stripe_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_events: {
        Row: {
          account: string | null
          error: string | null
          id: string
          livemode: boolean | null
          payload: Json
          processed_at: string | null
          received_at: string
          type: string
        }
        Insert: {
          account?: string | null
          error?: string | null
          id: string
          livemode?: boolean | null
          payload: Json
          processed_at?: string | null
          received_at?: string
          type: string
        }
        Update: {
          account?: string | null
          error?: string | null
          id?: string
          livemode?: boolean | null
          payload?: Json
          processed_at?: string | null
          received_at?: string
          type?: string
        }
        Relationships: []
      }
      stripe_payouts: {
        Row: {
          amount: number
          arrival_date: string
          automatic: boolean
          bank_last4: string | null
          bank_name: string | null
          business_id: string | null
          connected_account_id: string
          created_at: string
          currency: string
          destination_id: string | null
          failure_code: string | null
          failure_message: string | null
          id: string
          livemode: boolean
          method: string | null
          statement_descriptor: string | null
          status: string
          stripe_created: string
          stripe_payout_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          arrival_date: string
          automatic?: boolean
          bank_last4?: string | null
          bank_name?: string | null
          business_id?: string | null
          connected_account_id: string
          created_at?: string
          currency?: string
          destination_id?: string | null
          failure_code?: string | null
          failure_message?: string | null
          id?: string
          livemode?: boolean
          method?: string | null
          statement_descriptor?: string | null
          status: string
          stripe_created: string
          stripe_payout_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          arrival_date?: string
          automatic?: boolean
          bank_last4?: string | null
          bank_name?: string | null
          business_id?: string | null
          connected_account_id?: string
          created_at?: string
          currency?: string
          destination_id?: string | null
          failure_code?: string | null
          failure_message?: string | null
          id?: string
          livemode?: boolean
          method?: string | null
          statement_descriptor?: string | null
          status?: string
          stripe_created?: string
          stripe_payout_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_payouts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_refunds: {
        Row: {
          amount: number
          booking_id: string | null
          business_id: string | null
          created_at: string
          created_by_staff_id: string | null
          currency: string
          id: string
          raw: Json | null
          reason: string | null
          status: string | null
          stripe_refund_id: string
          transaction_id: string | null
        }
        Insert: {
          amount?: number
          booking_id?: string | null
          business_id?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          currency?: string
          id?: string
          raw?: Json | null
          reason?: string | null
          status?: string | null
          stripe_refund_id: string
          transaction_id?: string | null
        }
        Update: {
          amount?: number
          booking_id?: string | null
          business_id?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          currency?: string
          id?: string
          raw?: Json | null
          reason?: string | null
          status?: string | null
          stripe_refund_id?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stripe_refunds_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_refunds_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_refunds_created_by_staff_id_fkey"
            columns: ["created_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_refunds_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "stripe_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_transactions: {
        Row: {
          amount: number
          amount_refunded: number
          application_fee: number
          booking_id: string | null
          booking_ref: string | null
          business_id: string | null
          card_brand: string | null
          card_country: string | null
          card_last4: string | null
          charge_type: string | null
          connected_account_id: string | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string | null
          descriptor: string | null
          dispute_status: string | null
          id: string
          livemode: boolean | null
          net: number
          object_type: string | null
          on_behalf_of: string | null
          raw: Json
          receipt_url: string | null
          source: string | null
          source_moved_at: string | null
          source_moved_by: string | null
          source_original: string | null
          status: string | null
          stripe_created: string | null
          stripe_fee: number
          stripe_id: string
          updated_at: string
        }
        Insert: {
          amount?: number
          amount_refunded?: number
          application_fee?: number
          booking_id?: string | null
          booking_ref?: string | null
          business_id?: string | null
          card_brand?: string | null
          card_country?: string | null
          card_last4?: string | null
          charge_type?: string | null
          connected_account_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          descriptor?: string | null
          dispute_status?: string | null
          id?: string
          livemode?: boolean | null
          net?: number
          object_type?: string | null
          on_behalf_of?: string | null
          raw: Json
          receipt_url?: string | null
          source?: string | null
          source_moved_at?: string | null
          source_moved_by?: string | null
          source_original?: string | null
          status?: string | null
          stripe_created?: string | null
          stripe_fee?: number
          stripe_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          amount_refunded?: number
          application_fee?: number
          booking_id?: string | null
          booking_ref?: string | null
          business_id?: string | null
          card_brand?: string | null
          card_country?: string | null
          card_last4?: string | null
          charge_type?: string | null
          connected_account_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          descriptor?: string | null
          dispute_status?: string | null
          id?: string
          livemode?: boolean | null
          net?: number
          object_type?: string | null
          on_behalf_of?: string | null
          raw?: Json
          receipt_url?: string | null
          source?: string | null
          source_moved_at?: string | null
          source_moved_by?: string | null
          source_original?: string | null
          status?: string | null
          stripe_created?: string | null
          stripe_fee?: number
          stripe_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_transactions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_transactions_source_moved_by_fkey"
            columns: ["source_moved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      time_clock_shifts: {
        Row: {
          auto_closed_at: string | null
          clock_in_at: string
          clock_in_kiosk_id: string | null
          clock_in_kiosk_slug: string | null
          clock_out_at: string | null
          clock_out_kiosk_id: string | null
          clock_out_kiosk_slug: string | null
          created_at: string
          edited_at: string | null
          employee_id: string | null
          employee_name: string
          id: string
          photo_path: string | null
          reviewed_at: string | null
          updated_at: string
        }
        Insert: {
          auto_closed_at?: string | null
          clock_in_at: string
          clock_in_kiosk_id?: string | null
          clock_in_kiosk_slug?: string | null
          clock_out_at?: string | null
          clock_out_kiosk_id?: string | null
          clock_out_kiosk_slug?: string | null
          created_at?: string
          edited_at?: string | null
          employee_id?: string | null
          employee_name: string
          id?: string
          photo_path?: string | null
          reviewed_at?: string | null
          updated_at?: string
        }
        Update: {
          auto_closed_at?: string | null
          clock_in_at?: string
          clock_in_kiosk_id?: string | null
          clock_in_kiosk_slug?: string | null
          clock_out_at?: string | null
          clock_out_kiosk_id?: string | null
          clock_out_kiosk_slug?: string | null
          created_at?: string
          edited_at?: string | null
          employee_id?: string | null
          employee_name?: string
          id?: string
          photo_path?: string | null
          reviewed_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_clock_shifts_clock_in_kiosk_id_fkey"
            columns: ["clock_in_kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_clock_shifts_clock_out_kiosk_id_fkey"
            columns: ["clock_out_kiosk_id"]
            isOneToOne: false
            referencedRelation: "kiosks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_clock_shifts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "kiosk_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_analytics_labels: {
        Row: {
          label: string
          tour_id: string
          updated_at: string
        }
        Insert: {
          label: string
          tour_id: string
          updated_at?: string
        }
        Update: {
          label?: string
          tour_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_analytics_labels_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: true
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_name_aliases: {
        Row: {
          created_at: string
          id: string
          normalized_name: string
          raw_name: string | null
          source: string
          tour_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          normalized_name: string
          raw_name?: string | null
          source?: string
          tour_id: string
        }
        Update: {
          created_at?: string
          id?: string
          normalized_name?: string
          raw_name?: string | null
          source?: string
          tour_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_name_aliases_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_pax_tiers: {
        Row: {
          business_tour_id: string
          created_at: string
          currency: string
          description: string | null
          id: string
          is_active: boolean
          label: string
          price_cents: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          business_tour_id: string
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          is_active?: boolean
          label: string
          price_cents: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          business_tour_id?: string
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          is_active?: boolean
          label?: string
          price_cents?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_pax_tiers_business_tour_id_fkey"
            columns: ["business_tour_id"]
            isOneToOne: false
            referencedRelation: "business_tours"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_slot_closures: {
        Row: {
          closed_on: string
          created_at: string
          created_by: string | null
          id: string
          start_time: string
          tour_id: string
        }
        Insert: {
          closed_on: string
          created_at?: string
          created_by?: string | null
          id?: string
          start_time: string
          tour_id: string
        }
        Update: {
          closed_on?: string
          created_at?: string
          created_by?: string | null
          id?: string
          start_time?: string
          tour_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_slot_closures_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tour_slot_closures_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_timeslots: {
        Row: {
          created_at: string
          duration_minutes: number
          id: string
          is_active: boolean
          sort_order: number
          start_time: string
          tour_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          duration_minutes: number
          id?: string
          is_active?: boolean
          sort_order?: number
          start_time: string
          tour_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          id?: string
          is_active?: boolean
          sort_order?: number
          start_time?: string
          tour_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_timeslots_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      tours: {
        Row: {
          capacity: number
          color: string | null
          created_at: string
          id: string
          instructions: string | null
          is_active: boolean
          kind: string
          legacy_name_variations: string[]
          legacy_product_id: string | null
          meeting_point_address: string | null
          meeting_point_lat: number | null
          meeting_point_lng: number | null
          name: string
          notes: string | null
          updated_at: string
          analytics_label: string | null
        }
        Insert: {
          capacity: number
          color?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          is_active?: boolean
          kind: string
          legacy_name_variations?: string[]
          legacy_product_id?: string | null
          meeting_point_address?: string | null
          meeting_point_lat?: number | null
          meeting_point_lng?: number | null
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          capacity?: number
          color?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          is_active?: boolean
          kind?: string
          legacy_name_variations?: string[]
          legacy_product_id?: string | null
          meeting_point_address?: string | null
          meeting_point_lat?: number | null
          meeting_point_lng?: number | null
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          body: string
          booking_id: string | null
          business_id: string | null
          created_at: string
          customer_id: string | null
          direction: Database["public"]["Enums"]["sms_direction"]
          error: string | null
          from_phone: string
          id: string
          sent_by_staff_id: string | null
          status: string
          to_phone: string
          twilio_sid: string | null
        }
        Insert: {
          body: string
          booking_id?: string | null
          business_id?: string | null
          created_at?: string
          customer_id?: string | null
          direction?: Database["public"]["Enums"]["sms_direction"]
          error?: string | null
          from_phone: string
          id?: string
          sent_by_staff_id?: string | null
          status: string
          to_phone: string
          twilio_sid?: string | null
        }
        Update: {
          body?: string
          booking_id?: string | null
          business_id?: string | null
          created_at?: string
          customer_id?: string | null
          direction?: Database["public"]["Enums"]["sms_direction"]
          error?: string | null
          from_phone?: string
          id?: string
          sent_by_staff_id?: string | null
          status?: string
          to_phone?: string
          twilio_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_sent_by_staff_id_fkey"
            columns: ["sent_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      xano_mirror_queue: {
        Row: {
          attempts: number
          booking_id: string
          created_at: string
          fields: string[]
          id: number
          last_error: string | null
          next_attempt_at: string
          op: string
          sent_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          booking_id: string
          created_at?: string
          fields?: string[]
          id?: never
          last_error?: string | null
          next_attempt_at?: string
          op: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          booking_id?: string
          created_at?: string
          fields?: string[]
          id?: never
          last_error?: string | null
          next_attempt_at?: string
          op?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "xano_mirror_queue_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      xano_mirror_settings: {
        Row: {
          enabled: boolean
          id: boolean
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          id?: boolean
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activity_feed: {
        Args: {
          p_before_at?: string
          p_before_key?: string
          p_employee?: string
          p_events?: string[]
          p_from: string
          p_include_debug?: boolean
          p_kiosk?: string
          p_limit?: number
          p_source?: string
          p_staff?: string
          p_to: string
        }
        Returns: {
          actor_name: string
          actor_staff_id: string
          at: string
          changed: string[]
          employee_id: string
          employee_name: string
          entity: string
          entity_id: string
          event: string
          key: string
          kiosk_slug: string
          level: string
          payload: Json
          ref: string
          source: string
        }[]
      }
      analytics_bookings: {
        Args: {
          p_basis?: string
          p_business_id?: string
          p_end: string
          p_source?: string
          p_start: string
          p_tour?: string
        }
        Returns: {
          business: string
          created_at: string
          customer: string
          id: string
          pax: number
          source: string
          starts_at: string
          status: string
          tour: string
        }[]
      }
      analytics_daily_apply: {
        Args: {
          b: Database["public"]["Tables"]["bookings"]["Row"]
          sign: number
        }
        Returns: undefined
      }
      analytics_daily_by_tour: {
        Args: { p_end: string; p_start: string; p_tz: string }
        Returns: {
          bookings: number
          business_tour_id: string
          color: string
          day: number
          pax: number
          tour: string
        }[]
      }
      analytics_daily_rebuild: { Args: never; Returns: number }
      analytics_kiosk_bookings: {
        Args: {
          p_basis?: string
          p_business_id?: string
          p_end: string
          p_kiosk_slug?: string
          p_pay_type?: string
          p_start: string
          p_tour?: string
        }
        Returns: {
          business: string
          created_at: string
          customer: string
          id: string
          pax: number
          source: string
          starts_at: string
          status: string
          tour: string
        }[]
      }
      analytics_kiosk_source_tour: {
        Args: { p_basis?: string; p_end: string; p_start: string }
        Returns: {
          bookings: number
          business: string
          business_id: string
          color: string
          kiosk: string
          kiosk_slug: string
          pax: number
          pay_type: string
          tour: string
        }[]
      }
      analytics_label: {
        Args: { "": Database["public"]["Tables"]["tours"]["Row"] }
        Returns: {
          error: true
        } & "the function public.analytics_label with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      analytics_source_tour: {
        Args: {
          p_basis?: string
          p_end: string
          p_exclude_kiosk: boolean
          p_start: string
        }
        Returns: {
          bookings: number
          business: string
          business_id: string
          color: string
          pax: number
          source: string
          tour: string
        }[]
      }
      app_norm: { Args: { s: string }; Returns: string }
      booking_source_label: { Args: { p_channel: string }; Returns: string }
      bookings_checkin_manifest: {
        Args: { p_end: string; p_start: string }
        Returns: {
          remaining_pax: number
          slot_start: string
          total_pax: number
        }[]
      }
      bookings_sales_ytd: {
        Args: never
        Returns: {
          bookings: number
          guests: number
        }[]
      }
      capacity_alert_seats: {
        Args: { p_alert_id: string; p_starts_at: string }
        Returns: number
      }
      claim_due_scheduled_messages: {
        Args: { batch?: number }
        Returns: {
          attempts: number
          body: string | null
          booking_id: string | null
          business_id: string | null
          channel: string
          created_at: string
          customer_id: string | null
          id: string
          last_error: string | null
          provider_sid: string | null
          rule_id: string | null
          send_at: string
          sent_at: string | null
          status: string
          tag: string | null
          to_phone: string
          updated_at: string
          whatsapp_content_sid: string | null
          whatsapp_variables: Json | null
        }[]
        SetofOptions: {
          from: "*"
          to: "scheduled_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_xano_mirror_rows: {
        Args: { batch?: number }
        Returns: {
          attempts: number
          booking_id: string
          created_at: string
          fields: string[]
          id: number
          last_error: string | null
          next_attempt_at: string
          op: string
          sent_at: string | null
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "xano_mirror_queue"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      create_booking: {
        Args: {
          p_active_slots_only?: boolean
          p_business_tour_id: string
          p_created_by_staff_id?: string
          p_customer_email?: string
          p_customer_legacy_source?: string
          p_customer_name: string
          p_customer_phone?: string
          p_date: string
          p_due_cents?: number
          p_groupon_voucher_codes?: string[]
          p_groupon_voucher_urls?: string[]
          p_legacy_reference?: string
          p_notes?: string
          p_passengers?: number
          p_pax?: Json
          p_pricing?: string
          p_respect_closures?: boolean
          p_slot_start: string
          p_source_channel?: string
          p_status?: Database["public"]["Enums"]["booking_status"]
          p_total_override_cents?: number
        }
        Returns: {
          booking_id: string
          ends_at: string
          public_token: string
          starts_at: string
          total_cents: number
        }[]
      }
      current_kiosk_slug: { Args: never; Returns: string }
      current_staff: {
        Args: never
        Returns: {
          business_id: string
          role: Database["public"]["Enums"]["staff_role"]
          staff_id: string
        }[]
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      dashboard_monthly_guests: {
        Args: { p_end: string; p_start: string; p_tz?: string }
        Returns: {
          checked_guests: number
          day: number
          guests: number
        }[]
      }
      generate_booking_token: { Args: never; Returns: string }
      gp_shadow_summary: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          agree: number
          both_none: number
          different_product: number
          errors: number
          fee_mismatches: number
          median_ms: number
          ours_only: number
          passenger_mismatches: number
          tier_ai: number
          tier_fuzzy: number
          tier_merchant: number
          tier_none: number
          tier_title: number
          total: number
          xano_only: number
        }[]
      }
      groupon_candidates: {
        Args: never
        Returns: {
          aliases: string[]
          business_id: string
          business_name: string
          business_tour_id: string
          groupon_fee_cents: number
          merchant_names: string[]
          product_name: string
          tour_id: string
          tour_name: string
        }[]
      }
      heal_ledger_booking_links: {
        Args: { p_refs?: string[] }
        Returns: number
      }
      ignore_email_match: {
        Args: { p_queue_id: string }
        Returns: {
          ai_confidence: string | null
          ai_confidence_score: number | null
          booking_channel: string | null
          business_id: string | null
          created_at: string
          id: string
          legacy_company_id: string | null
          original_product_name: string | null
          parsed: Json | null
          reason: string
          resolved_at: string | null
          resolved_by_staff_id: string | null
          resolved_tour_id: string | null
          status: string
          suggested_tour_id: string | null
          supplier: string | null
        }
        SetofOptions: {
          from: "*"
          to: "email_match_queue"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      kiosk_cash_reconciliation: {
        Args: { p_business?: string; p_from: string; p_to: string }
        Returns: {
          after_close_cents: number
          after_close_count: number
          business_date: string
          business_id: string
          business_name: string
          closed: boolean
          closed_at: string
          closed_by_name: string
          closing_id: string
          commission_cents: number
          commission_cents_corrected: number
          corrected_at: string
          correction_note: string
          counted_cash_cents: number
          counted_cash_cents_corrected: number
          diff_cents: number
          effective_commission_cents: number
          effective_counted_cash_cents: number
          entered_manually: boolean
          kiosk_id: string
          kiosk_slug: string
          reported_card_cents: number
          reviewed_at: string
          reviewed_by_name: string
          system_card_cents: number
          system_card_count: number
          system_card_gross_cents: number
          system_cash_cents: number
          system_cash_count: number
          to_collect_cents: number
        }[]
      }
      kiosk_pin_in_use: {
        Args: { p_except?: string; p_pin: string }
        Returns: boolean
      }
      mailroom_claim_alerts: {
        Args: never
        Returns: {
          error: string
          id: string
          received_at: string
          status: string
          subject: string
          warnings: string[]
        }[]
      }
      mailroom_claim_pending: {
        Args: {
          p_limit: number
          p_max_attempts: number
          p_retry_after_minutes: number
        }
        Returns: {
          attempts: number
          id: string
          legacy_company_id: string
          provider_email_id: string
          raw_text: string
          received_at: string
          subject: string
          to_addresses: string[]
        }[]
      }
      mailroom_retry: { Args: { p_email_id: string }; Returns: string }
      mailroom_set_aside: { Args: { p_email_id: string }; Returns: string }
      mailroom_summary: {
        Args: never
        Returns: {
          booked_today: number
          failed: number
          last_received_at: string
          warnings_week: number
          working: number
        }[]
      }
      manager_shared_guest_ids: { Args: never; Returns: string[] }
      match_ota_tour: {
        Args: {
          p_channel: string
          p_company: string
          p_product: string
          p_supplier: string
        }
        Returns: {
          business_id: string
          business_tour_id: string
          method: string
          tour_id: string
          tour_name: string
        }[]
      }
      message_link_customer: {
        Args: { p_at: string; p_business_id?: string; p_phone: string }
        Returns: {
          business_id: string
          customer_id: string
        }[]
      }
      messaging_conversations: {
        Args: { p_before?: string; p_limit?: number; p_search?: string }
        Returns: {
          counterpart: string
          customer_name: string
          has_sms: boolean
          has_whatsapp: boolean
          last_at: string
          last_body: string
          last_channel: string
          last_direction: string
          message_count: number
          whatsapp_window_open: boolean
        }[]
      }
      messaging_thread: {
        Args: { p_counterpart: string }
        Returns: {
          body: string
          channel: string
          created_at: string
          direction: string
          from_phone: string
          id: string
          status: string
          to_phone: string
        }[]
      }
      payments_feed: {
        Args: {
          p_business?: string
          p_end: string
          p_limit?: number
          p_offset?: number
          p_q?: string
          p_source?: string
          p_start: string
          p_status?: string
          p_tender?: string
        }
        Returns: {
          amount: number
          amount_refunded: number
          booking_id: string
          booking_ref: string
          booking_starts_at: string
          business_id: string
          business_name: string
          card_brand: string
          card_last4: string
          currency: string
          customer_email: string
          customer_name: string
          id: string
          kind: string
          occurred_at: string
          receipt_url: string
          source: string
          source_original: string
          status: string
          stripe_id: string
          total_count: number
          void_reason: string
          voided_at: string
        }[]
      }
      payments_scope: {
        Args: {
          p_business?: string
          p_end: string
          p_q?: string
          p_source?: string
          p_start: string
          p_status?: string
          p_tender?: string
        }
        Returns: {
          amount: number
          amount_refunded: number
          booking_id: string
          booking_ref: string
          booking_starts_at: string
          business_id: string
          business_name: string
          card_brand: string
          card_last4: string
          currency: string
          customer_email: string
          customer_name: string
          effective_status: string
          id: string
          kind: string
          occurred_at: string
          receipt_url: string
          source: string
          source_original: string
          status: string
          stripe_id: string
          void_reason: string
          voided_at: string
        }[]
      }
      payments_summary: {
        Args: {
          p_business?: string
          p_end: string
          p_q?: string
          p_source?: string
          p_start: string
          p_status?: string
          p_tender?: string
        }
        Returns: {
          card_count: number
          card_gross: number
          card_refunded: number
          cash_count: number
          cash_refunded: number
          cash_total: number
          commission: number
          refunded: number
        }[]
      }
      prune_booking_sync_log: { Args: never; Returns: number }
      record_kiosk_closing: {
        Args: {
          p_app_build: string
          p_business_date: string
          p_business_id: string
          p_card_cents: number
          p_card_count: number
          p_cash_cents: number
          p_cash_count: number
          p_closed_by_name: string
          p_commission_cents: number
          p_date_label: string
          p_device_id: string
          p_emailed: boolean
          p_emailed_to: string
          p_employee_id: string
          p_kiosk_id: string
          p_kiosk_slug: string
          p_printed_at: string
          p_products: Json
          p_sales_count: number
          p_total_cents: number
        }
        Returns: string
      }
      request_employee: {
        Args: never
        Returns: {
          id: string
          name: string
        }[]
      }
      resolve_email_match: {
        Args: { p_queue_id: string; p_tour_id: string }
        Returns: {
          ai_confidence: string | null
          ai_confidence_score: number | null
          booking_channel: string | null
          business_id: string | null
          created_at: string
          id: string
          legacy_company_id: string | null
          original_product_name: string | null
          parsed: Json | null
          reason: string
          resolved_at: string | null
          resolved_by_staff_id: string | null
          resolved_tour_id: string | null
          status: string
          suggested_tour_id: string | null
          supplier: string | null
        }
        SetofOptions: {
          from: "*"
          to: "email_match_queue"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      restore_booking: {
        Args: { p_booking_id: string }
        Returns: {
          status: Database["public"]["Enums"]["booking_status"]
        }[]
      }
      seller_commissions: {
        Args: { p_from: string; p_kiosk_slug?: string; p_to: string }
        Returns: {
          business_date: string
          business_id: string
          commission_cents: number
          employee_id: string
          employee_name: string
          kiosk_slug: string
          sales: number
          sales_cents: number
        }[]
      }
      set_booked_at_bulk: { Args: { p_rows: Json }; Returns: number }
      sms_conversations: {
        Args: never
        Returns: {
          counterpart: string
          last_at: string
          last_body: string
          last_direction: Database["public"]["Enums"]["sms_direction"]
          message_count: number
        }[]
      }
      source_label: {
        Args: { b: Database["public"]["Tables"]["bookings"]["Row"] }
        Returns: string
      }
      stripe_dispute_rate: {
        Args: { p_business?: string; p_days?: number }
        Returns: {
          disputes: number
          payments: number
          since: string
        }[]
      }
      stripe_disputes_summary: {
        Args: { p_business?: string; p_since?: string }
        Returns: {
          amount: number
          bucket: string
          disputes: number
        }[]
      }
      stripe_payments_summary: {
        Args: { p_end: string; p_start: string }
        Returns: {
          application_fees: number
          gross: number
          net: number
          refunded: number
          stripe_fees: number
          txn_count: number
        }[]
      }
      team_commissions: {
        Args: { p_business?: string; p_from: string; p_to: string }
        Returns: {
          commission_cents: number
          employee_id: string
          employee_name: string
        }[]
      }
      team_sales: {
        Args: { p_business?: string; p_end: string; p_start: string }
        Returns: {
          card_cents: number
          cash_cents: number
          employee_id: string
          employee_name: string
          sales: number
        }[]
      }
      text_array_union: {
        Args: { a: string[]; b: string[] }
        Returns: string[]
      }
      time_clock_auto_close: { Args: never; Returns: number }
      time_clock_hours: {
        Args: { p_end: string; p_start: string }
        Returns: {
          days: number
          employee_id: string
          employee_name: string
          minutes: number
          needs_review: number
          open_shifts: number
          shifts: number
        }[]
      }
      void_booking: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: {
          voided_at: string
          voided_by_name: string
          voided_by_staff_id: string
        }[]
      }
      web_employee_lock: { Args: { p_employee: string }; Returns: undefined }
      voucher_repeats: {
        Args: { b: Database["public"]["Tables"]["bookings"]["Row"] }
        Returns: Json
      }
      web_employee_unlock: {
        Args: { p_pin: string }
        Returns: {
          id: string
          name: string
        }[]
      }
      whatsapp_window_open: { Args: { p_phone: string }; Returns: boolean }
      xano_mirror_origin: { Args: never; Returns: string }
    }
    Enums: {
      booking_status:
        | "pending"
        | "confirmed"
        | "checked_in"
        | "completed"
        | "cancelled"
      kiosk_status: "active" | "revoked"
      sms_direction: "inbound" | "outbound"
      staff_role: "owner" | "business_manager" | "check_in"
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
    Enums: {
      booking_status: [
        "pending",
        "confirmed",
        "checked_in",
        "completed",
        "cancelled",
      ],
      kiosk_status: ["active", "revoked"],
      sms_direction: ["inbound", "outbound"],
      staff_role: ["owner", "business_manager", "check_in"],
    },
  },
} as const
