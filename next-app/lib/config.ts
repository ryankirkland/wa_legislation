export const APP_NAME = 'WA Leg Tracker'

export function getSqlitePath(): string {
  return process.env.WA_LEG_DB_PATH ?? '../wa_leg.sqlite'
}

export function useSupabaseForAppReads(): boolean {
  return process.env.NEXT_APP_DATA_BACKEND === 'supabase'
}
