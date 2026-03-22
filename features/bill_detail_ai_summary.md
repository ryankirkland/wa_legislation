# Bill Detail + AI Summary Feature

## Product Goal
For each bill family, provide:
- complete lifecycle timeline,
- variant-aware status/actions,
- voting details,
- amendments/documents,
- AI narrative with citations.

See shared payloads: `features/payload_examples.md`.

## Data Sources
### Existing strong coverage
- Bill metadata/variants: `GetLegislation`.
- Status timeline: `GetCurrentStatus`, `GetLegislativeStatusChangesByBillId`.
- Sponsors: `GetSponsors`.
- Votes: `GetRollCalls`.
- Amendments: `GetAmendmentsForBiennium`.
- Documents: `GetDocuments`.

### New enrichment sources
- Outcomes: governor signed/veto endpoints.
- Category timeline: recap categories endpoint.
- Document breadth: `GetDocumentClasses` and `GetDocumentsByClass`.

## Required Tables/Views
- Existing: `bills`, `bill_status_current`, `bill_status_events`, `sponsors`, `roll_calls`, `votes`, `amendments`, `documents`.
- Planned: `bill_outcomes`, `bill_categories`.
- Planned AI tables:
  - `bill_document_text`
  - `bill_ai_summaries`
  - `bill_ai_summary_sources`

## Helper Functions (planned)
- `helpers/document_classes.py`
- existing `helpers/get_bill_documents.py` extended with class-aware fetch.
- AI pipeline module (new): `helpers/ai_summaries.py` (or separate service layer).

## Concrete Implementation Steps
1. Extend document ingestion to optionally enumerate classes then fetch by class.
2. Add `bill_outcomes` + `bill_categories` joins to bill detail query model.
3. Add text extraction worker:
   - fetch `htm_url`/`pdf_url`
   - store normalized text + hash in `bill_document_text`.
4. Build summary input assembler that merges:
   - status events
   - outcomes
   - amendments
   - roll calls
   - selected document text
5. Generate and store summaries in `bill_ai_summaries` with `input_hash`.
6. Store source references in `bill_ai_summary_sources` for citation UX.
7. Update bill detail page with an AI Summary tab and source-linked evidence list.

## Acceptance Criteria
- Bill detail page shows normalized outcomes and category timeline.
- Summary regeneration occurs only when source hash changes.
- Every summary includes event/document citations.
- Users can inspect raw timeline data alongside AI output.
