
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "album_photos": {
                  Row: {
                    "added_at": string,"album_id": string,"photo_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"album_id": string,"photo_id": string,"position"?: number
                  }
                  Update: {
                    "added_at"?: string,"album_id"?: string,"photo_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "album_photos_album_id_fkey"
      columns: ["album_id"]
isOneToOne: false
      referencedRelation: "albums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "album_photos_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: false
      referencedRelation: "photos"
      referencedColumns: ["id"]
    }
                  ]
                },"albums": {
                  Row: {
                    "cover_photo_id": string | null,"created_at": string,"deleted_at": string | null,"description": string,"event_id": string,"id": string,"is_published": boolean,"photo_count": number,"position": number,"published_photo_count": number,"slug": string,"title": string,"translations": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_photo_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"event_id": string,"id"?: string,"is_published"?: boolean,"photo_count"?: number,"position"?: number,"published_photo_count"?: number,"slug": string,"title": string,"translations"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "cover_photo_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"event_id"?: string,"id"?: string,"is_published"?: boolean,"photo_count"?: number,"position"?: number,"published_photo_count"?: number,"slug"?: string,"title"?: string,"translations"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "albums_cover_photo_fk"
      columns: ["cover_photo_id"]
isOneToOne: false
      referencedRelation: "photos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "albums_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"analytics_events": {
                  Row: {
                    "album_id": string | null,"created_at": string,"device": string,"event_id": string | null,"id": number,"kind": string,"path": string,"photo_id": string | null,"referrer_host": string
                  }
                  ComputedFields: never
                  Insert: {
                    "album_id"?: string | null,"created_at"?: string,"device"?: string,"event_id"?: string | null,"id"?: never,"kind": string,"path"?: string,"photo_id"?: string | null,"referrer_host"?: string
                  }
                  Update: {
                    "album_id"?: string | null,"created_at"?: string,"device"?: string,"event_id"?: string | null,"id"?: never,"kind"?: string,"path"?: string,"photo_id"?: string | null,"referrer_host"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "analytics_events_album_id_fkey"
      columns: ["album_id"]
isOneToOne: false
      referencedRelation: "albums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "analytics_events_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "analytics_events_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: false
      referencedRelation: "photos"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_email": string,"actor_id": string | null,"created_at": string,"details": NonNullable<Json>,"entity_id": string,"entity_type": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_email"?: string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string,"entity_type"?: string,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_email"?: string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string,"entity_type"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"name": string,"position": number,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name": string,"position"?: number,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name"?: string,"position"?: number,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"contact_messages": {
                  Row: {
                    "created_at": string,"email": string,"id": string,"message": string,"name": string,"read_at": string | null,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id"?: string,"message": string,"name": string,"read_at"?: string | null,"subject"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: string,"message"?: string,"name"?: string,"read_at"?: string | null,"subject"?: string
                  }
                  Relationships: [
                    
                  ]
                },"download_policies": {
                  Row: {
                    "allow_album_zip": boolean | null,"allow_downloads": boolean | null,"allow_event_zip": boolean | null,"allow_original": boolean | null,"allow_web": boolean | null,"event_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_album_zip"?: boolean | null,"allow_downloads"?: boolean | null,"allow_event_zip"?: boolean | null,"allow_original"?: boolean | null,"allow_web"?: boolean | null,"event_id": string,"updated_at"?: string
                  }
                  Update: {
                    "allow_album_zip"?: boolean | null,"allow_downloads"?: boolean | null,"allow_event_zip"?: boolean | null,"allow_original"?: boolean | null,"allow_web"?: boolean | null,"event_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "download_policies_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_categories": {
                  Row: {
                    "category_id": string,"event_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"event_id": string
                  }
                  Update: {
                    "category_id"?: string,"event_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_categories_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_categories_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_photographers": {
                  Row: {
                    "event_id": string,"photographer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"photographer_id": string
                  }
                  Update: {
                    "event_id"?: string,"photographer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_photographers_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_photographers_photographer_id_fkey"
      columns: ["photographer_id"]
isOneToOne: false
      referencedRelation: "photographers"
      referencedColumns: ["id"]
    }
                  ]
                },"event_secrets": {
                  Row: {
                    "event_id": string,"password_hash": string | null,"password_version": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"password_hash"?: string | null,"password_version"?: number,"updated_at"?: string
                  }
                  Update: {
                    "event_id"?: string,"password_hash"?: string | null,"password_version"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_secrets_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_tags": {
                  Row: {
                    "event_id": string,"tag_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"tag_id": string
                  }
                  Update: {
                    "event_id"?: string,"tag_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_tags_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_tags_tag_id_fkey"
      columns: ["tag_id"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "cover_photo_id": string | null,"created_at": string,"created_by": string | null,"credits": string,"deleted_at": string | null,"description": string,"end_date": string | null,"event_date": string | null,"gallery_layout": string | null,"id": string,"is_featured": boolean,"is_password_protected": boolean,"is_sample": boolean,"location": string,"photo_count": number,"published_at": string | null,"published_photo_count": number,"publishing_mode": string,"search_vector": unknown,"seo_description": string,"seo_title": string,"slug": string,"status": string,"title": string,"translations": NonNullable<Json>,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_photo_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"credits"?: string,"deleted_at"?: string | null,"description"?: string,"end_date"?: string | null,"event_date"?: string | null,"gallery_layout"?: string | null,"id"?: string,"is_featured"?: boolean,"is_password_protected"?: boolean,"is_sample"?: boolean,"location"?: string,"photo_count"?: number,"published_at"?: string | null,"published_photo_count"?: number,"publishing_mode"?: string,"search_vector"?: never,"seo_description"?: string,"seo_title"?: string,"slug": string,"status"?: string,"title": string,"translations"?: NonNullable<Json>,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "cover_photo_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"credits"?: string,"deleted_at"?: string | null,"description"?: string,"end_date"?: string | null,"event_date"?: string | null,"gallery_layout"?: string | null,"id"?: string,"is_featured"?: boolean,"is_password_protected"?: boolean,"is_sample"?: boolean,"location"?: string,"photo_count"?: number,"published_at"?: string | null,"published_photo_count"?: number,"publishing_mode"?: string,"search_vector"?: never,"seo_description"?: string,"seo_title"?: string,"slug"?: string,"status"?: string,"title"?: string,"translations"?: NonNullable<Json>,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_cover_photo_fk"
      columns: ["cover_photo_id"]
isOneToOne: false
      referencedRelation: "photos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"gallery_access": {
                  Row: {
                    "access_level": string,"created_at": string,"event_id": string,"granted_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_level"?: string,"created_at"?: string,"event_id": string,"granted_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "access_level"?: string,"created_at"?: string,"event_id"?: string,"granted_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gallery_access_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gallery_access_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gallery_access_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"photo_tags": {
                  Row: {
                    "photo_id": string,"tag_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "photo_id": string,"tag_id": string
                  }
                  Update: {
                    "photo_id"?: string,"tag_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "photo_tags_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: false
      referencedRelation: "photos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photo_tags_tag_id_fkey"
      columns: ["tag_id"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id"]
    }
                  ]
                },"photo_variants": {
                  Row: {
                    "bytes": number,"created_at": string,"format": string,"height": number,"id": string,"kind": string,"photo_id": string,"storage_path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes": number,"created_at"?: string,"format": string,"height": number,"id"?: string,"kind": string,"photo_id": string,"storage_path": string,"width": number
                  }
                  Update: {
                    "bytes"?: number,"created_at"?: string,"format"?: string,"height"?: number,"id"?: string,"kind"?: string,"photo_id"?: string,"storage_path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "photo_variants_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: false
      referencedRelation: "photos"
      referencedColumns: ["id"]
    }
                  ]
                },"photographers": {
                  Row: {
                    "bio": string,"created_at": string,"id": string,"instagram": string | null,"name": string,"profile_id": string | null,"slug": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string,"created_at"?: string,"id"?: string,"instagram"?: string | null,"name": string,"profile_id"?: string | null,"slug": string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "bio"?: string,"created_at"?: string,"id"?: string,"instagram"?: string | null,"name"?: string,"profile_id"?: string | null,"slug"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "photographers_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"photos": {
                  Row: {
                    "alt_text": string,"blur_data_url": string | null,"caption": string,"content_hash": string,"created_at": string,"deleted_at": string | null,"dominant_color": string | null,"event_id": string,"exif": NonNullable<Json>,"file_size": number,"height": number | null,"id": string,"is_featured": boolean,"is_published": boolean,"is_sample": boolean,"mime_type": string,"original_filename": string,"original_path": string,"photographer_id": string | null,"position": number,"published_at": string | null,"status": string,"taken_at": string | null,"title": string,"updated_at": string,"upload_batch_id": string | null,"uploaded_by": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_text"?: string,"blur_data_url"?: string | null,"caption"?: string,"content_hash": string,"created_at"?: string,"deleted_at"?: string | null,"dominant_color"?: string | null,"event_id": string,"exif"?: NonNullable<Json>,"file_size": number,"height"?: number | null,"id"?: string,"is_featured"?: boolean,"is_published"?: boolean,"is_sample"?: boolean,"mime_type": string,"original_filename"?: string,"original_path": string,"photographer_id"?: string | null,"position"?: number,"published_at"?: string | null,"status"?: string,"taken_at"?: string | null,"title"?: string,"updated_at"?: string,"upload_batch_id"?: string | null,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "alt_text"?: string,"blur_data_url"?: string | null,"caption"?: string,"content_hash"?: string,"created_at"?: string,"deleted_at"?: string | null,"dominant_color"?: string | null,"event_id"?: string,"exif"?: NonNullable<Json>,"file_size"?: number,"height"?: number | null,"id"?: string,"is_featured"?: boolean,"is_published"?: boolean,"is_sample"?: boolean,"mime_type"?: string,"original_filename"?: string,"original_path"?: string,"photographer_id"?: string | null,"position"?: number,"published_at"?: string | null,"status"?: string,"taken_at"?: string | null,"title"?: string,"updated_at"?: string,"upload_batch_id"?: string | null,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "photos_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photos_photographer_id_fkey"
      columns: ["photographer_id"]
isOneToOne: false
      referencedRelation: "photographers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photos_upload_batch_id_fkey"
      columns: ["upload_batch_id"]
isOneToOne: false
      referencedRelation: "upload_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photos_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"processing_jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"finished_at": string | null,"id": string,"last_error": string | null,"photo_id": string,"started_at": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"finished_at"?: string | null,"id"?: string,"last_error"?: string | null,"photo_id": string,"started_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"finished_at"?: string | null,"id"?: string,"last_error"?: string | null,"photo_id"?: string,"started_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "processing_jobs_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: true
      referencedRelation: "photos"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"deactivated_at": string | null,"display_name": string,"email": string,"id": string,"role": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deactivated_at"?: string | null,"display_name"?: string,"email": string,"id": string,"role"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deactivated_at"?: string | null,"display_name"?: string,"email"?: string,"id"?: string,"role"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_role_fkey"
      columns: ["role"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["key"]
    }
                  ]
                },"removal_requests": {
                  Row: {
                    "created_at": string,"email": string,"handled_by": string | null,"id": string,"name": string,"photo_reference": string,"reason": string,"resolved_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"handled_by"?: string | null,"id"?: string,"name": string,"photo_reference": string,"reason"?: string,"resolved_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"handled_by"?: string | null,"id"?: string,"name"?: string,"photo_reference"?: string,"reason"?: string,"resolved_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "removal_requests_handled_by_fkey"
      columns: ["handled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "description": string,"key": string,"name": string,"rank": number
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string,"key": string,"name": string,"rank": number
                  }
                  Update: {
                    "description"?: string,"key"?: string,"name"?: string,"rank"?: number
                  }
                  Relationships: [
                    
                  ]
                },"site_settings": {
                  Row: {
                    "data": NonNullable<Json>,"id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "data"?: NonNullable<Json>,"id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "data"?: NonNullable<Json>,"id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tags": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"upload_batches": {
                  Row: {
                    "album_id": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"duplicates": number,"event_id": string,"failed": number,"id": string,"processed": number,"status": string,"total_files": number,"updated_at": string,"uploaded": number
                  }
                  ComputedFields: never
                  Insert: {
                    "album_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"duplicates"?: number,"event_id": string,"failed"?: number,"id"?: string,"processed"?: number,"status"?: string,"total_files"?: number,"updated_at"?: string,"uploaded"?: number
                  }
                  Update: {
                    "album_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"duplicates"?: number,"event_id"?: string,"failed"?: number,"id"?: string,"processed"?: number,"status"?: string,"total_files"?: number,"updated_at"?: string,"uploaded"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "upload_batches_album_id_fkey"
      columns: ["album_id"]
isOneToOne: false
      referencedRelation: "albums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "upload_batches_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "upload_batches_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "analytics_daily":
{ Args: { "p_days"?: number }; Returns: {
              "day": string,"kind": string,"total": number
            }[]
                           },
"analytics_summary":
{ Args: { "p_days"?: number }; Returns: {
              "kind": string,"total": number
            }[]
                           },
"can_contribute":
{ Args: { "p_event": string }; Returns: boolean
                           },
"can_upload_original":
{ Args: { "p_path": string }; Returns: boolean
                           },
"current_role_key":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"event_is_listed":
{ Args: { "p_event": string }; Returns: boolean
                           },
"event_is_open":
{ Args: { "p_event": string }; Returns: boolean
                           },
"has_gallery_access":
{ Args: { "p_event": string }; Returns: boolean
                           },
"is_owner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"photo_is_granted":
{ Args: { "p_photo": string }; Returns: boolean
                           },
"photo_is_open":
{ Args: { "p_photo": string }; Returns: boolean
                           },
"popular_events":
{ Args: { "p_days"?: number,"p_limit"?: number }; Returns: {
              "downloads": number,"event_id": string,"slug": string,"title": string,"views": number
            }[]
                           },
"refresh_album_counts":
{ Args: { "p_album": string }; Returns: undefined
                           },
"refresh_batch_counts":
{ Args: { "p_batch": string }; Returns: undefined
                           },
"refresh_event_counts":
{ Args: { "p_event": string }; Returns: undefined
                           },
"search_events":
{ Args: { "p_query": string }; Returns: {
              "cover_photo_id": string | null,
"created_at": string,
"created_by": string | null,
"credits": string,
"deleted_at": string | null,
"description": string,
"end_date": string | null,
"event_date": string | null,
"gallery_layout": string | null,
"id": string,
"is_featured": boolean,
"is_password_protected": boolean,
"is_sample": boolean,
"location": string,
"photo_count": number,
"published_at": string | null,
"published_photo_count": number,
"publishing_mode": string,
"search_vector": unknown,
"seo_description": string,
"seo_title": string,
"slug": string,
"status": string,
"title": string,
"translations": NonNullable<Json>,
"updated_at": string,
"visibility": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "events"
        isOneToOne: false
        isSetofReturn: true
      } },
"storage_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "originals_bytes": number,"photo_count": number,"trashed_count": number,"variant_count": number,"variants_bytes": number
            }[]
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
