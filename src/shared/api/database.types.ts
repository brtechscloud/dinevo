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
          id: string
          name: string
          owner_id: string | null
          revision: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          owner_id?: string | null
          revision?: string
          slug: string
        }
        Update: {
          id?: string
          name?: string
          owner_id?: string | null
          revision?: string
          slug?: string
        }
        Relationships: []
      }
      products: {
        Row: {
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_service_point: { Args: { point_label: string; venue_slug: string }; Returns: string }
      advance_service: { Args: { next_status: string; request_id: string }; Returns: undefined }
      create_menu: { Args: { venue_name: string }; Returns: string }
      create_staff_invite: { Args: { venue_slug: string }; Returns: string }
      delete_category: {
        Args: { category_id: string; expected_revision: string }
        Returns: undefined
      }
      delete_product: {
        Args: { expected_revision: string; product_id: string }
        Returns: undefined
      }
      join_staff: { Args: { invite_code: string; staff_name: string }; Returns: string }
      move_category: {
        Args: { category_id: string; direction: number; expected_revision: string }
        Returns: undefined
      }
      move_product: {
        Args: { direction: number; expected_revision: string; product_id: string }
        Returns: undefined
      }
      my_menu_slug: { Args: Record<PropertyKey, never>; Returns: string }
      remove_service_point: { Args: { point_id: string }; Returns: undefined }
      remove_staff: { Args: { member_id: string }; Returns: undefined }
      rename_menu: { Args: { expected_revision: string; venue_name: string }; Returns: undefined }
      request_service: { Args: { point_id: string; venue_slug: string }; Returns: string }
      save_category: {
        Args: { category_id?: string; category_name: string; expected_revision: string }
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
      service_board: { Args: { venue_slug: string }; Returns: Json }
      service_point: { Args: { point_id: string; venue_slug: string }; Returns: Json }
      service_status: { Args: { point_id: string; request_id: string }; Returns: string }
      service_venues: { Args: Record<PropertyKey, never>; Returns: Json }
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
