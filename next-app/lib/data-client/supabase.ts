import type { DataClient } from './types'

// Placeholder adapter: selected in deployed environments once Supabase is configured.
export const supabaseDataClient: DataClient = {
  health: () => ({ status: 'ok' }),
  listBiennia: () => { throw new Error('Supabase adapter not configured yet') },
  sessionStats: () => { throw new Error('Supabase adapter not configured yet') },
  listAppointments: () => { throw new Error('Supabase adapter not configured yet') },
  listCommitteesForFilter: () => { throw new Error('Supabase adapter not configured yet') },
  listTopicsForFilter: () => { throw new Error('Supabase adapter not configured yet') },
  billTopicTags: () => { throw new Error('Supabase adapter not configured yet') },
  search: () => { throw new Error('Supabase adapter not configured yet') },
  homeSummary: () => { throw new Error('Supabase adapter not configured yet') },
  latestBillActivity: () => { throw new Error('Supabase adapter not configured yet') },
  billList: () => { throw new Error('Supabase adapter not configured yet') },
  billListTotal: () => { throw new Error('Supabase adapter not configured yet') },
  billDetailCore: () => { throw new Error('Supabase adapter not configured yet') },
  dataFreshness: () => { throw new Error('Supabase adapter not configured yet') },
  legislators: () => { throw new Error('Supabase adapter not configured yet') },
  legislatorDetail: () => { throw new Error('Supabase adapter not configured yet') },
  committees: () => { throw new Error('Supabase adapter not configured yet') },
  committeeDetail: () => { throw new Error('Supabase adapter not configured yet') },
}
