// Actualizează din schema locală cu npm run db:types.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      categories: {
        Row: {
          id: string
          menu_id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          menu_id: string
          name: string
          position: number
        }
        Update: {
          id?: string
          menu_id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: 'categories_menu_id_fkey'
            columns: ['menu_id']
            isOneToOne: false
            referencedRelation: 'menus'
            referencedColumns: ['id']
          },
        ]
      }
      menus: {
        Row: {
          address: string
          creation_key: string | null
          id: string
          name: string
          owner_id: string | null
          revision: string
          slug: string
          staff_home: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          creation_key?: string | null
          id?: string
          name: string
          owner_id?: string | null
          revision?: string
          slug: string
          staff_home?: string
        }
        Update: {
          address?: string
          creation_key?: string | null
          id?: string
          name?: string
          owner_id?: string | null
          revision?: string
          slug?: string
          staff_home?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          auto_stock: boolean
          available: boolean
          category: string
          category_id: string
          description: string
          id: string
          image_url: string | null
          menu_id: string
          name: string
          portion: string
          position: number
          price_bani: number
          sample_image: number | null
        }
        ComputedFields: never
        Insert: {
          auto_stock?: boolean
          available: boolean
          category: string
          category_id: string
          description: string
          id?: string
          image_url?: string | null
          menu_id: string
          name: string
          portion: string
          position: number
          price_bani: number
          sample_image?: number | null
        }
        Update: {
          auto_stock?: boolean
          available?: boolean
          category?: string
          category_id?: string
          description?: string
          id?: string
          image_url?: string | null
          menu_id?: string
          name?: string
          portion?: string
          position?: number
          price_bani?: number
          sample_image?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'products_menu_id_category_id_category_fkey'
            columns: ['menu_id', 'category_id', 'category']
            isOneToOne: false
            referencedRelation: 'categories'
            referencedColumns: ['menu_id', 'id', 'name']
          },
          {
            foreignKeyName: 'products_menu_id_fkey'
            columns: ['menu_id']
            isOneToOne: false
            referencedRelation: 'menus'
            referencedColumns: ['id']
          },
        ]
      }
      venue_pulses: {
        Row: {
          menu_id: string
          revision: string
        }
        ComputedFields: never
        Insert: {
          menu_id: string
          revision?: string
        }
        Update: {
          menu_id?: string
          revision?: string
        }
        Relationships: [
          {
            foreignKeyName: 'venue_pulses_menu_id_fkey'
            columns: ['menu_id']
            isOneToOne: true
            referencedRelation: 'menus'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_cart_item: {
        Args: {
          guest_key: string
          modifier_ids: string[]
          note: string
          product_id: string
          quantity: number
        }
        Returns: string
      }
      add_ingredient: {
        Args: {
          initial_unit_bani?: number
          item_name: string
          min_qty: number
          opening_qty: number
          unit_code: string
          venue_slug: string
        }
        Returns: undefined
      }
      add_service_point: { Args: { point_label: string; venue_slug: string }; Returns: string }
      advance_item: { Args: { item_id: string; next_status: string }; Returns: undefined }
      advance_service: { Args: { next_status: string; request_id: string }; Returns: undefined }
      allocate_company_bill: {
        Args: {
          allocations: Json
          buyer_cif: string
          invoice_number: string
          issued_on: string
          lines: Json
          message_id: string
          proof: string
          request_id: string
          supplier_cif: string
          supplier_name: string
          venue_slug: string
        }
        Returns: string
      }
      answer_reservation: {
        Args: { accept: boolean; expected_revision: number; guest_key: string }
        Returns: undefined
      }
      assign_visit: { Args: { member_id?: string; visit_id: string }; Returns: undefined }
      bill_receipt_document: { Args: { receipt_id: string; venue_slug: string }; Returns: Json }
      clear_visit_cart: { Args: { visit_id: string }; Returns: undefined }
      close_bill_delivery: {
        Args: { delivery_id: string; reason: string; request_id: string; venue_slug: string }
        Returns: string
      }
      close_visit: { Args: { visit_id: string }; Returns: undefined }
      company_intake: { Args: { venue_slug: string }; Returns: Json }
      configure_point: {
        Args: {
          point_id?: string
          point_kind: string
          point_label: string
          seat_count: number
          sort_index: number
          venue_slug: string
          zone_name: string
        }
        Returns: string
      }
      configure_point_with_gallery: {
        Args: {
          gallery_change?: Json
          point_id?: string
          point_kind: string
          point_label: string
          seat_count: number
          sort_index: number
          venue_slug: string
          zone_name: string
        }
        Returns: string
      }
      confirm_bill_delivery: {
        Args: { delivery_id: string; lines: Json; request_id: string; venue_slug: string }
        Returns: string
      }
      confirm_bill_receipt: {
        Args: {
          delivery_id: string
          lines: Json
          received_on: string
          request_id: string
          venue_slug: string
        }
        Returns: string
      }
      count_stock: {
        Args: {
          counted_qty: number
          expected_stock: number
          ingredient_id: string
          min_qty: number
          reason: string
          request_id?: string
          venue_slug: string
        }
        Returns: undefined
      }
      create_menu: { Args: { venue_name: string }; Returns: string }
      create_purchase: {
        Args: { lines: Json; supplier_name: string; venue_slug: string }
        Returns: undefined
      }
      create_role_staff_link: { Args: { staff_role: string; venue_slug: string }; Returns: Json }
      create_staff_invite: { Args: { venue_slug: string }; Returns: string }
      create_staff_link: { Args: { venue_slug: string }; Returns: Json }
      create_stock_store: { Args: { store_name: string; venue_slug: string }; Returns: undefined }
      customer_history: {
        Args: { customer_ref: string; page_index: number; venue_slug: string }
        Returns: {
          items: string
          order_id: string
          ordered_at: string
          point_label: string
          settled: boolean
          total_bani: number
          total_rows: number
        }[]
      }
      customers: {
        Args: { page_index: number; search_term: string; venue_slug: string }
        Returns: {
          available_points: number
          last_point: string
          last_seen: string
          nickname: string
          paid_bani: number
          preferences: string
          redeemed: number
          ref: string
          revision: number
          total_rows: number
          visits: number
        }[]
      }
      decide_order: {
        Args: { accept: boolean; order_id: string; reason: string }
        Returns: undefined
      }
      delete_category: {
        Args: { category_id: string; expected_revision: string }
        Returns: undefined
      }
      delete_product: {
        Args: { expected_revision: string; product_id: string }
        Returns: undefined
      }
      dispatch_stock_transfer: {
        Args: {
          destination_store: string
          lines: Json
          request_id: string
          source_store: string
          venue_slug: string
        }
        Returns: string
      }
      fiscal_companies: { Args: Record<PropertyKey, never>; Returns: Json }
      guest_order_state: { Args: { guest_key: string }; Returns: Json }
      import_delivery: {
        Args: { delivery: Json; point_id: string; venue_slug: string }
        Returns: string
      }
      integration_day: { Args: { business_day: string; venue_slug: string }; Returns: Json }
      join_staff: { Args: { invite_code: string; staff_name: string }; Returns: string }
      join_visit: {
        Args: { access_pin: string; guest_key: string; point_id: string }
        Returns: string
      }
      kitchen_orders: { Args: { venue_slug: string }; Returns: Json }
      lot_workspace: { Args: { venue_slug: string }; Returns: Json }
      media_for_edit: { Args: { target_id: string; target_kind: string }; Returns: Json }
      media_image: { Args: { media_id: string }; Returns: string }
      media_thumbnails: { Args: { target_kind: string; venue_slug: string }; Returns: Json }
      menu_availability: {
        Args: { venue_slug: string }
        Returns: {
          available: boolean
          product_id: string
        }[]
      }
      move_bill_delivery: {
        Args: {
          delivery_id: string
          destination_slug: string
          lines: Json
          reason: string
          request_id: string
          venue_slug: string
        }
        Returns: string
      }
      move_category: {
        Args: { category_id: string; direction: number; expected_revision: string }
        Returns: undefined
      }
      move_product: {
        Args: { direction: number; expected_revision: string; product_id: string }
        Returns: undefined
      }
      my_menu_slug: { Args: Record<PropertyKey, never>; Returns: string }
      open_visit: { Args: { guests_count: number; point_id: string }; Returns: string }
      operations_overview: {
        Args: { company_id?: string; span_days?: number; venue_slug: string }
        Returns: Json
      }
      order_options: { Args: { venue_slug: string }; Returns: Json }
      pending_orders: { Args: { venue_slug: string }; Returns: Json }
      place_order: {
        Args: { expected_cart: Json; guest_key: string; request_id: string; shared: boolean }
        Returns: undefined
      }
      point_gallery: { Args: { point_ref: string; venue_slug: string }; Returns: Json }
      post_lot_count: {
        Args: {
          lines: Json
          reason: string
          request_id: string
          store_id: string
          venue_slug: string
        }
        Returns: undefined
      }
      post_lot_loss: {
        Args: {
          lines: Json
          reason: string
          request_id: string
          store_id: string
          venue_slug: string
        }
        Returns: undefined
      }
      preview_staff_invite: { Args: { invite_code: string }; Returns: Json }
      procurement_overview: { Args: { venue_slug: string }; Returns: Json }
      propose_reservation: {
        Args: { expected_revision: number; point_id: string; reservation_id: string }
        Returns: undefined
      }
      receive_invoice: {
        Args: {
          invoice_number: string
          issued_on: string
          lines: Json
          request_id: string
          supplier_name: string
          venue_slug: string
        }
        Returns: string
      }
      receiving_stores: { Args: { venue_slug: string }; Returns: Json }
      record_bill_storno: {
        Args: {
          amount_bani: number
          bill_id: string
          lines: Json
          reference: string
          request_id: string
          venue_slug: string
        }
        Returns: string
      }
      record_payment: {
        Args: {
          amount_bani: number
          method: string
          request_id: string
          tip_bani: number
          visit_id: string
        }
        Returns: undefined
      }
      record_stock_loss: {
        Args: {
          ingredient_id: string
          quantity: number
          reason: string
          request_id: string
          venue_slug: string
        }
        Returns: undefined
      }
      remove_service_point: { Args: { point_id: string }; Returns: undefined }
      remove_staff: { Args: { member_id: string }; Returns: undefined }
      rename_menu: { Args: { expected_revision: string; venue_name: string }; Returns: undefined }
      rename_organization: {
        Args: { expected_revision: string; organization_name: string }
        Returns: undefined
      }
      request_reservation: {
        Args: {
          contact: string
          customer_name: string
          ends_at: string
          guest_key: string
          guests_count: number
          notes: string
          point_kind: string
          preferred_point_id?: string
          space_id?: string
          starts_at: string
          venue_slug: string
        }
        Returns: string
      }
      request_service: { Args: { point_id: string; venue_slug: string }; Returns: string }
      reservation_action: {
        Args: { action_name: string; expected_revision: number; reservation_id: string }
        Returns: undefined
      }
      reservation_conflicts: {
        Args: { ends_at: string; starts_at: string; venue_slug: string }
        Returns: Json
      }
      reservation_options: { Args: { venue_slug: string }; Returns: Json }
      reservation_plan: {
        Args: {
          ends_at: string
          guests_count: number
          point_kind: string
          space_id?: string
          starts_at: string
          venue_slug: string
        }
        Returns: Json
      }
      reservation_status: { Args: { guest_key: string }; Returns: Json }
      reservations: { Args: { business_day: string; venue_slug: string }; Returns: Json }
      resolve_bill_delivery: {
        Args: { delivery_id: string; lines: Json; request_id: string; venue_slug: string }
        Returns: string
      }
      resolve_purchase: {
        Args: { purchase_id: string; receive: boolean; venue_slug: string }
        Returns: undefined
      }
      resolve_stock_transfer: {
        Args: { action: string; reason?: string; transfer_id: string; venue_slug: string }
        Returns: undefined
      }
      return_bill_receipt: {
        Args: {
          lines: Json
          reason: string
          receipt_id: string
          request_id: string
          venue_slug: string
        }
        Returns: string
      }
      revoke_staff_invite: { Args: { invite_id: string; venue_slug: string }; Returns: undefined }
      save_category: {
        Args: { category_id?: string; category_name: string; expected_revision: string }
        Returns: string
      }
      save_customer: {
        Args: {
          customer_ref: string
          display_name: string
          expected_revision: number
          notes: string
          spend_points: number
          venue_slug: string
        }
        Returns: undefined
      }
      save_fiscal_company: {
        Args: {
          buyer_cif: string
          company_name: string
          expected_revision?: string
          venue_slugs: string[]
        }
        Returns: undefined
      }
      save_location: {
        Args: {
          address: string
          expected_revision?: string
          request_id: string
          staff_home: string
          venue_name: string
          venue_slug?: string
        }
        Returns: string
      }
      save_product: {
        Args: {
          available: boolean
          category_id: string
          description: string
          expected_revision: string
          image_url?: string
          portion: string
          price_bani: number
          product_id?: string
          product_name: string
          remove_sample?: boolean
        }
        Returns: string
      }
      save_product_with_photo: {
        Args: {
          available: boolean
          category_id: string
          description: string
          expected_revision: string
          image_url?: string
          media_change?: Json
          portion: string
          price_bani: number
          product_id?: string
          product_name: string
          remove_sample?: boolean
        }
        Returns: string
      }
      save_reservation: {
        Args: {
          contact: string
          customer_name: string
          ends_at: string
          expected_revision?: number
          guests_count: number
          notes: string
          point_id: string
          reservation_id?: string
          starts_at: string
          venue_slug: string
        }
        Returns: string
      }
      save_venue_layout: {
        Args: { expected_revision: number; floor_plan: Json; venue_slug: string }
        Returns: number
      }
      service_board: { Args: { venue_slug: string }; Returns: Json }
      service_point: { Args: { point_id: string; venue_slug: string }; Returns: Json }
      service_status: { Args: { point_id: string; request_id: string }; Returns: string }
      service_venues: { Args: Record<PropertyKey, never>; Returns: Json }
      set_auto_stock: {
        Args: {
          enabled: boolean
          expected_revision: string
          product_id: string
          venue_slug: string
        }
        Returns: string
      }
      set_cart_quantity: {
        Args: { guest_key: string; item_id: string; quantity: number }
        Returns: undefined
      }
      set_recipe: {
        Args: { lines: Json; product_id: string; venue_slug: string }
        Returns: undefined
      }
      set_role_permissions: {
        Args: { permissions: string[]; staff_role: string; venue_slug: string }
        Returns: undefined
      }
      set_routing: {
        Args: { modifiers: Json; product_id: string; station_name: string }
        Returns: undefined
      }
      set_shift: { Args: { member_id: string; working: boolean }; Returns: undefined }
      set_staff_access: {
        Args: { member_id: string; permissions?: string[]; staff_role: string; venue_slug: string }
        Returns: undefined
      }
      set_visit_size: {
        Args: { expected_count: number; guests_count: number; visit_id: string }
        Returns: undefined
      }
      spv_context: { Args: { venue_slug: string }; Returns: Json }
      spv_receipt_status: {
        Args: { buyer_cif: string; environment: string; message_ids: string[]; venue_slug: string }
        Returns: {
          invoice_number: string
          location_name: string
          message_id: string
        }[]
      }
      staff_invites: { Args: { venue_slug: string }; Returns: Json }
      stock_overview: { Args: { venue_slug: string }; Returns: Json }
      supplier_save: {
        Args: {
          contact_email: string
          contact_name: string
          enabled: boolean
          ingredient_ids: string[]
          payment_terms: string
          supplier_id: string
          supplier_name: string
          venue_slug: string
        }
        Returns: string
      }
      supply_link: {
        Args: { delivery_id: string; purchase_id: string; venue_slug: string }
        Returns: undefined
      }
      supply_order: {
        Args: {
          delivery_date: string
          lines: Json
          request_id: string
          supplier_id: string
          venue_slug: string
        }
        Returns: string
      }
      team_access: { Args: { venue_slug: string }; Returns: Json }
      transfer_workspace: { Args: { venue_slug: string }; Returns: Json }
      venue_insights: { Args: { span_days: number; venue_slug: string }; Returns: Json }
      venue_layout: { Args: { venue_slug: string }; Returns: Json }
      visit_bill: { Args: { visit_id: string }; Returns: Json }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
