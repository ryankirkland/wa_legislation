import { useSupabaseForAppReads } from '@/lib/config'
import { sqliteDataClient } from './sqlite'
import { supabaseDataClient } from './supabase'

export function getDataClient() {
  return useSupabaseForAppReads() ? supabaseDataClient : sqliteDataClient
}
