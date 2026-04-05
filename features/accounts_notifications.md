# Accounts, Follows, And Notifications Feature

**Status:** NOT IMPLEMENTED
- ✅ Login / Sign Up UI links exist in the navigation
- ✅ "Following" page exists in navigation
- ❌ No auth system implemented — Login/Sign Up links go nowhere functional
- ❌ No user tables, follow tables, or notification tables in the database
- ❌ No notification delivery infrastructure
- ❌ The "Following" nav item communicates no value proposition to unauthenticated users

**Note:** The Following/notification value proposition should be clearly communicated on the home page and login screen even before the feature is built — users need to understand *why* they would create an account.

---

## Product Goal
Allow users to sign up and receive personalized updates for:
- followed bills,
- followed legislators,
- followed committees,
- followed categories/topics.

See shared payloads: `features/payload_examples.md` for upstream event structures used to generate notifications.

## Data Sources For Notification Events
Primary event sources after gap closure:
- `bill_outcomes` (signed/veto/partial veto/rejected heuristic).
- `bill_status_events` (status changes).
- `roll_calls` + `votes` (new vote activity).
- `committee_meetings` + `committee_meeting_items` (new hearings/agenda updates).
- `bill_categories` (topic changes or category-relevant activity).

## Required Product Tables (planned)
- `users`
- `user_contact_methods`
- `user_preferences`
- `user_follow_bills`
- `user_follow_legislators`
- `user_follow_committees`
- `user_follow_categories`
- `notification_events`
- `notification_deliveries`

## Helper/Service Functions (planned)
- `helpers/notification_events.py`
  - materialize_event_rows(changeset)
- `helpers/notification_dispatch.py`
  - dispatch_email(...)
  - dispatch_sms(...)
- Auth integration module (outside current helpers, app/service layer).

## Concrete Implementation Steps
1. Build auth/user subsystem (provider-backed).
2. Add follow/preference tables and CRUD endpoints.
3. Add event materialization job that runs after each ingest run:
   - compare last watermark
   - create deduplicated `notification_events` rows.
4. Add eligibility resolver:
   - map events to user follows (bill/legislator/committee/category).
5. Add delivery worker and provider adapters for email/SMS.
6. Add retry + dead-letter tracking in `notification_deliveries`.
7. Add user-facing notification history and settings pages.

## Acceptance Criteria
- Users can manage follows for bills/legislators/committees/categories.
- Ingest runs produce deterministic notification events.
- Delivery attempts are auditable and retryable.
- No duplicate sends for same `(user, event, channel)`.
