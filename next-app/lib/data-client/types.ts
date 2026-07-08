export type SponsorItem = {
  sponsor_id: number
  sponsor_name: string
  sponsor_entity_type: string
}

export type BillFeedItem = {
  biennium: string
  bill_number: number
  bill_id: string
  short_description: string | null
  introduced_date: string | null
  active: number | null
  current_action_date: string | null
  current_status: string | null
  current_history_line: string | null
  variants: number
  governor_stage: string
  /** Topic tags, batched into the list query — one query per page instead of
   *  one HTTP request per bill. */
  topics: string[]
}

export type HomeSummary = {
  latest_introduced: Array<{
    bill_number: number
    bill_id: string
    bill_name: string | null
    bill_summary: string | null
    action_date: string | null
    sponsor_items: SponsorItem[]
    sponsors: string
  }>
  governor_feed: Array<{
    action_date: string | null
    action: string
    outcome_type: string
    bill_id: string
    bill_number: number
    bill_name: string | null
    bill_summary: string | null
    sponsor_items: SponsorItem[]
    sponsors: string
  }>
  outcome_breakdown: Array<{ governor_stage: string; bills: number }>
  introduced_trend: Array<{ date: string; bills: number }>
}

export type LatestBillActivity = {
  action_date: string | null
  status: string | null
  history_line: string | null
  bill_id: string
  bill_number: number
  bill_name: string | null
  bill_summary: string | null
}

export type BillDetail = {
  biennium: string
  bill_number: number
  governor_stage: string
  variants: Array<{
    bill_id: string
    short_description: string | null
    long_description: string | null
    legal_title: string | null
    introduced_date: string | null
    active: number | null
  }>
  status_events: Array<{
    bill_id: string
    action_date: string | null
    status: string | null
    history_line: string | null
    status_chamber: string | null
  }>
  categories: Array<{ action_date: string | null; category: string | null; history_text: string | null; agency: string | null }>
  sponsors: Array<{
    sponsor_id: number | null
    sponsor_name: string | null
    sponsor_entity_type: string | null
    sponsor_type: string | null
    is_primary: number | null
    sponsor_photo_link: string | null
  }>
  vote_summary: Array<{
    vote_date: string | null
    agency: string | null
    motion: string | null
    sequence_number: number | null
    yea: number
    nay: number
    absent: number
    excused: number
    other: number
    total: number
  }>
  vote_sessions: Array<{
    roll_call_key: string
    vote_date: string | null
    agency: string | null
    motion: string | null
    sequence_number: number | null
    yea: number
    nay: number
    absent: number
    excused: number
    other: number
    total: number
    votes: Array<{
      member_id: number | null
      name: string | null
      vote: string | null
      party: string | null
    }>
  }>
  documents: Array<{ bill_id: string; document_class: string | null; name: string | null; htm_url: string | null; pdf_url: string | null }>
  amendments_meta: Array<{
    bill_id: string
    name: string | null
    floor_number: number | null
    sponsor_name: string | null
    type: string | null
    description: string | null
    floor_action: string | null
    floor_action_date: string | null
    htm_url: string | null
    pdf_url: string | null
  }>
  full_bill_text: string | null
  source_text_links: any[]
  amendment_diffs: any[]
  version_diffs: any[]
  text_versions: any[]
  text_assets_loaded: boolean
  ai_summary: string
  /** Set when a real generated summary exists in ai_summaries; null = placeholder text. */
  ai_summary_meta: { model: string; generated_at: string } | null
}

export type LegislatorListItem = {
  legislator_id: number
  long_name: string | null
  agency: string | null
  party: string | null
  district: string | null
  sponsored_bills: number
  prime_sponsored: number
  co_sponsored: number
  total_votes: number
  committees: number
}

export type LegislatorDetail = {
  profile: {
    legislator_id: number
    biennium: string | null
    name: string | null
    long_name: string | null
    agency: string | null
    party: string | null
    district: string | null
    legislator_photo_link: string | null
    phone: string | null
    email: string | null
    sponsored_bills: number
    sponsor_biennia: number
    total_votes: number
    committees: number
  }
  bills_over_time: Array<{ date: string | null; bills: number }>
  vote_breakdown: Array<{ vote: string | null; votes: number }>
  vote_activity: Array<{
    vote_date: string | null
    vote: string | null
    agency: string | null
    bill_id: string | null
    bill_number: number | null
    motion: string | null
    sequence_number: number | null
    short_description: string | null
    legal_title: string | null
    amendment_name: string | null
    amendment_floor_number: number | null
    amendment_sponsor_name: string | null
    amendment_description: string | null
    amendment_htm_url: string | null
    amendment_pdf_url: string | null
  }>
  committees: Array<{
    committee_id: number
    agency: string | null
    name: string | null
    role: string | null
  }>
  sponsored_bills: Array<{
    biennium: string
    bill_number: number
    bill_id: string
    sponsor_type: string | null
    is_primary: number | null
    short_description: string | null
    legal_title: string | null
    introduced_date: string | null
  }>
  ai_summary: string | null
  ai_summary_meta: { model: string; generated_at: string } | null
}

export type CommitteeListItem = {
  committee_id: number
  agency: string | null
  name: string | null
  memberships: number
  meetings: number
  hearing_items: number
}

export type CommitteeDetail = {
  profile: {
    committee_id: number
    biennium: string | null
    agency: string | null
    name: string | null
    long_name: string | null
    acronym: string | null
    memberships: number
    meetings: number
    hearing_items: number
  }
  members: Array<{
    legislator_id: number
    long_name: string | null
    party: string | null
    district: string | null
    legislator_photo_link: string | null
  }>
  meetings: Array<{
    meeting_date: string | null
    cancelled: number | null
    agenda_id: number
    committee_type: string | null
    items: number
    bills: Array<{
      bill_id: string | null
      bill_number: number | null
      hearing_type: string | null
      short_description: string | null
    }>
  }>
  hearing_types: Array<{ hearing_type: string | null; items: number }>
}

export type SearchResults = {
  bills: Array<{ bill_number: number; bill_id: string; short_description: string | null; variants: number }>
  /** Full-text matches from bill text (FTS5), excluding bills already in `bills`.
   *  Snippet highlights are delimited with [[ and ]] for safe client rendering. */
  text_matches: Array<{ bill_number: number; bill_id: string; short_description: string | null; snippet: string | null }>
  legislators: Array<{ legislator_id: number; long_name: string | null; party: string | null; district: string | null }>
  committees: Array<{ committee_id: number; agency: string | null; name: string | null }>
}

export type AppointmentItem = {
  bill_id: string
  bill_number: number
  nominee: string
  introduced_date: string | null
  committee: string | null
  confirmation_status: 'Confirmed' | 'Returned to Rules' | 'Pending'
  confirmed_date: string | null
  yeas: number | null
  nays: number | null
}

export type SessionStats = {
  total_bills: number
  bills_signed: number
  bills_vetoed: number
  introduced_this_week: number
  upcoming_meetings: number
}

export type DataFreshness = {
  /** Finish time of the most recent successful ingest run, if recorded. */
  last_ingest_finished: string | null
  /** Most recent legislative action date present in the data. */
  latest_action_date: string | null
}

export type DataClient = {
  health(): { status: 'ok' }
  listBiennia(): string[]
  sessionStats(biennium: string): SessionStats
  listAppointments(args: { biennium: string; search?: string | null; committee?: string | null; status?: string | null }): AppointmentItem[]
  listCommitteesForFilter(biennium: string): string[]
  listTopicsForFilter(biennium: string): Array<{ topic: string; bill_count: number }>
  billTopicTags(biennium: string, billNumber: number): string[]
  search(args: { biennium: string; q: string; limit: number }): SearchResults
  homeSummary(args: { biennium: string; limit: number }): HomeSummary
  latestBillActivity(args: { biennium: string }): LatestBillActivity | null
  billList(args: {
    biennium: string
    search?: string | null
    onlyActive?: boolean
    committee?: string | null
    governorStage?: string | null
    topics?: string[] | null
    limit: number
    offset: number
  }): BillFeedItem[]
  billListTotal(args: {
    biennium: string
    search?: string | null
    onlyActive?: boolean
    committee?: string | null
    governorStage?: string | null
    topics?: string[] | null
  }): number
  billDetailCore(args: { biennium: string; billNumber: number; includeTextAssets?: boolean }): BillDetail | null
  legislators(args: {
    biennium: string
    limit: number
    offset: number
    search?: string | null
    chamber?: string | null
    party?: string | null
    district?: string | null
  }): LegislatorListItem[]
  dataFreshness(): DataFreshness
  legislatorDetail(args: { legislatorId: number }): LegislatorDetail | null
  committees(args: { biennium: string; limit: number; offset: number; search?: string | null }): CommitteeListItem[]
  committeeDetail(args: { committeeId: number }): CommitteeDetail | null
}
