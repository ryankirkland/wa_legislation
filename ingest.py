import hashlib
import re
from datetime import datetime, date, timezone
import requests
from lxml import etree

import db


LEG_BASE = "https://wslwebservices.leg.wa.gov/legislationservice.asmx"
DOC_BASE = "https://wslwebservices.leg.wa.gov/legislativedocumentservice.asmx"
SPONSOR_BASE = "https://wslwebservices.leg.wa.gov/sponsorservice.asmx"
COMMITTEE_BASE = "https://wslwebservices.leg.wa.gov/committeeservice.asmx"
COMMITTEE_MEETING_BASE = "https://wslwebservices.leg.wa.gov/committeemeetingservice.asmx"


# ---------- tiny coercion helpers ----------
def _txt(node, xpath):
    res = node.xpath(xpath)
    if not res or res[0].text is None:
        return None
    s = res[0].text.strip()
    return s if s else None

def _bool(s):
    if s is None: return None
    v = s.strip().lower()
    if v in ("true","1","yes"): return True
    if v in ("false","0","no"): return False
    return None

def _int(s):
    if not s: return None
    try: return int(s.strip())
    except: return None

def _date(s):
    if not s: return None
    s = s.strip()
    if s.endswith("Z"): s = s[:-1]
    if "." in s: s = s.split(".",1)[0]
    if s.startswith("0001-01-01"): return None
    if len(s) == 10 and s.count("-")==2: return s
    try:
        return datetime.fromisoformat(s).date().isoformat()
    except:
        return None

def _datetime(s):
    if not s:
        return None
    s = s.strip()
    if s.endswith("Z"):
        s = s[:-1]
    if s.startswith("0001-01-01"):
        return None
    try:
        return datetime.fromisoformat(s).isoformat(timespec="seconds")
    except Exception:
        try:
            return datetime.fromisoformat(s.split(".", 1)[0]).isoformat(timespec="seconds")
        except Exception:
            return None


# ---------- endpoint clients ----------
def _get_xml(url, params, timeout=60):
    from helpers.raw_store import raw_get
    r = raw_get(url, params=params, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)

def get_legislation_introduced_since_root(since_date: str):
    url = f"{LEG_BASE}/GetLegislationIntroducedSince"
    return _get_xml(url, {"sinceDate": since_date}, timeout=120)

def get_legislation_root(biennium: str, bill_number: str):
    url = f"{LEG_BASE}/GetLegislation"
    return _get_xml(url, {"biennium": biennium, "billNumber": bill_number})

def get_current_status_root(biennium: str, bill_number: str):
    url = f"{LEG_BASE}/GetCurrentStatus"
    return _get_xml(url, {"biennium": biennium, "billNumber": bill_number})

def get_status_changes_by_bill_id_root(biennium: str, bill_id: str, begin_date: str, end_date: str):
    url = f"{LEG_BASE}/GetLegislativeStatusChangesByBillId"
    return _get_xml(url, {"biennium": biennium, "billId": bill_id, "beginDate": begin_date, "endDate": end_date}, timeout=120)

def get_status_changes_by_bill_number_root(biennium: str, bill_number: str, begin_date: str, end_date: str):
    url = f"{LEG_BASE}/GetLegislativeStatusChangesByBillNumber"
    return _get_xml(url, {"biennium": biennium, "billNumber": bill_number, "beginDate": begin_date, "endDate": end_date}, timeout=120)

def get_status_changes_by_date_range_root(biennium: str, begin_date: str, end_date: str):
    url = f"{LEG_BASE}/GetLegislativeStatusChangesByDateRange"
    return _get_xml(url, {"biennium": biennium, "beginDate": begin_date, "endDate": end_date}, timeout=120)

def get_legislation_historical_recap_categories_root(
    biennium: str,
    bill_number: str,
    begin_date: str,
    end_date: str,
):
    url = f"{LEG_BASE}/GetLegislationHistoricalRecapCategoriesByLegislationNumber"
    return _get_xml(
        url,
        {"biennium": biennium, "billNumber": bill_number, "beginDate": begin_date, "endDate": end_date},
        timeout=120,
    )

def get_sponsors_root(biennium: str, bill_id: str):
    url = f"{LEG_BASE}/GetSponsors"
    return _get_xml(url, {"biennium": biennium, "billId": bill_id})

def get_rollcalls_root(biennium: str, bill_number: str):
    url = f"{LEG_BASE}/GetRollCalls"
    return _get_xml(url, {"biennium": biennium, "billNumber": bill_number})

def get_amendments_root(biennium: str, bill_number: str):
    url = f"{LEG_BASE}/GetAmendmentsForBiennium"
    return _get_xml(url, {"biennium": biennium, "billNumber": bill_number})

def get_documents_root(biennium: str, named_like: str):
    # MVP: we search documents by "namedLike". For bills, passing bill number often works,
    # but you may later want a more precise pattern per doc class.
    url = f"{DOC_BASE}/GetDocuments"
    return _get_xml(url, {"biennium": biennium, "namedLike": named_like}, timeout=120)

def get_document_classes_root(biennium: str):
    url = f"{DOC_BASE}/GetDocumentClasses"
    return _get_xml(url, {"biennium": biennium}, timeout=120)

def get_documents_by_class_root(biennium: str, document_class: str):
    url = f"{DOC_BASE}/GetDocumentsByClass"
    # Parameter names vary by historical docs; try common variants.
    param_options = [
        {"biennium": biennium, "documentClass": document_class},
        {"biennium": biennium, "docClass": document_class},
        {"biennium": biennium, "className": document_class},
        {"biennium": biennium, "documentClass": document_class, "namedLike": ""},
        {"biennium": biennium, "documentClass": document_class, "namedLike": " "},
    ]
    last_exc = None
    for params in param_options:
        try:
            return _get_xml(url, params, timeout=120)
        except Exception as exc:
            last_exc = exc
    if last_exc:
        raise last_exc
    return _get_xml(url, {"biennium": biennium, "documentClass": document_class}, timeout=120)

def get_all_documents_by_class_root(biennium: str, document_class: str):
    url = f"{DOC_BASE}/GetAllDocumentsByClass"
    return _get_xml(url, {"biennium": biennium, "documentClass": document_class}, timeout=120)

def get_governor_signed_root(biennium: str, agency: str):
    url = f"{LEG_BASE}/GetLegislationGovernorSigned"
    return _get_xml(url, {"biennium": biennium, "agency": agency}, timeout=120)

def get_governor_veto_root(biennium: str, agency: str):
    url = f"{LEG_BASE}/GetLegislationGovernorVeto"
    return _get_xml(url, {"biennium": biennium, "agency": agency}, timeout=120)

def get_governor_partial_veto_root(biennium: str, agency: str):
    url = f"{LEG_BASE}/GetLegislationGovernorPartialVeto"
    return _get_xml(url, {"biennium": biennium, "agency": agency}, timeout=120)

def get_legislator_roster_root(biennium: str):
    url = f"{SPONSOR_BASE}/GetSponsors"
    return _get_xml(url, {"biennium": biennium}, timeout=120)

def get_active_committees_root():
    url = f"{COMMITTEE_BASE}/GetActiveCommittees"
    return _get_xml(url, {}, timeout=120)

def get_active_committee_members_root(agency: str, committee_name: str):
    url = f"{COMMITTEE_BASE}/GetActiveCommitteeMembers"
    return _get_xml(url, {"agency": agency, "committeeName": committee_name}, timeout=120)

def get_committee_meetings_root(begin_date: str, end_date: str):
    url = f"{COMMITTEE_MEETING_BASE}/GetCommitteeMeetings"
    return _get_xml(url, {"beginDate": begin_date, "endDate": end_date}, timeout=120)

def get_revised_committee_meetings_root(changed_since_date: str):
    url = f"{COMMITTEE_MEETING_BASE}/GetRevisedCommitteeMeetings"
    return _get_xml(url, {"changedSinceDate": changed_since_date}, timeout=120)

def get_committee_meeting_items_root(agenda_id: int):
    url = f"{COMMITTEE_MEETING_BASE}/GetCommitteeMeetingItems"
    return _get_xml(url, {"agendaId": agenda_id}, timeout=120)


# ---------- parsers ----------
def parse_legislation_summary_node(leg: etree._Element) -> dict:
    biennium = _txt(leg, "./*[local-name()='Biennium'][1]")
    bill_id = _txt(leg, "./*[local-name()='BillId'][1]")
    bill_number = _int(_txt(leg, "./*[local-name()='BillNumber'][1]"))

    return {
        "biennium": biennium,
        "bill_id": bill_id,
        "bill_number": bill_number,
        "short_description": _txt(leg, "./*[local-name()='ShortDescription'][1]"),
        "long_description": _txt(leg, "./*[local-name()='LongDescription'][1]"),
        "legal_title": _txt(leg, "./*[local-name()='LegalTitle'][1]"),
        "introduced_date": _date(_txt(leg, "./*[local-name()='IntroducedDate'][1]")),
        "active": _bool(_txt(leg, "./*[local-name()='Active'][1]")),
        "state_fiscal_note": _bool(_txt(leg, "./*[local-name()='StateFiscalNote'][1]")),
        "local_fiscal_note": _bool(_txt(leg, "./*[local-name()='LocalFiscalNote'][1]")),
        "appropriations": _bool(_txt(leg, "./*[local-name()='Appropriations'][1]")),
        "requested_by_governor": _bool(_txt(leg, "./*[local-name()='RequestedByGovernor'][1]")),
        "requested_by_budget_committee": _bool(_txt(leg, "./*[local-name()='RequestedByBudgetCommittee'][1]")),
        "requested_by_department": _bool(_txt(leg, "./*[local-name()='RequestedByDepartment'][1]")),
        "requested_by_other": _bool(_txt(leg, "./*[local-name()='RequestedByOther'][1]")),
        "original_agency": _txt(leg, "./*[local-name()='OriginalAgency'][1]"),
        "last_seen_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }

def parse_legislation_summary(root: etree._Element, bill_id: str | None = None) -> dict:
    # Select the <Legislation> that matches bill_id when provided.
    if bill_id:
        leg = root.xpath(f"//*[local-name()='Legislation']/*[local-name()='BillId' and text()='{bill_id}']/..")
    else:
        leg = root.xpath("//*[local-name()='Legislation'][1]")
    if not leg:
        return {}
    return parse_legislation_summary_node(leg[0])

def parse_current_status(root: etree._Element) -> dict:
    history_line = _txt(root, "./*[local-name()='HistoryLine'][1]")
    status = _txt(root, "./*[local-name()='Status'][1]")
    return {
        "bill_id": _txt(root, "./*[local-name()='BillId'][1]"),
        "history_line": history_line,
        "action_date": _date(_txt(root, "./*[local-name()='ActionDate'][1]")),
        "status": status,
        "status_chamber": db.infer_status_chamber(status, history_line),
        "amended_by_opposite_body": _bool(_txt(root, "./*[local-name()='AmendedByOppositeBody'][1]")),
        "partial_veto": _bool(_txt(root, "./*[local-name()='PartialVeto'][1]")),
        "veto": _bool(_txt(root, "./*[local-name()='Veto'][1]")),
        "amendments_exist": _bool(_txt(root, "./*[local-name()='AmendmentsExist'][1]")),
        "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }

def parse_status_events(root: etree._Element, biennium: str) -> list[dict]:
    out = []
    for st in root.xpath("//*[local-name()='LegislativeStatus']"):
        bill_id = _txt(st, "./*[local-name()='BillId'][1]")
        action_date = _date(_txt(st, "./*[local-name()='ActionDate'][1]"))
        status = _txt(st, "./*[local-name()='Status'][1]")
        history = _txt(st, "./*[local-name()='HistoryLine'][1]")

        key_src = "|".join([biennium or "", bill_id or "", action_date or "", status or "", history or ""]).encode("utf-8")
        event_key = hashlib.sha256(key_src).hexdigest()

        out.append({
            "event_key": event_key,
            "biennium": biennium,
            "bill_id": bill_id,
            "action_date": action_date,
            "status": status,
            "history_line": history,
            "status_chamber": db.infer_status_chamber(status, history),
            "amended_by_opposite_body": _bool(_txt(st, "./*[local-name()='AmendedByOppositeBody'][1]")),
            "partial_veto": _bool(_txt(st, "./*[local-name()='PartialVeto'][1]")),
            "veto": _bool(_txt(st, "./*[local-name()='Veto'][1]")),
            "amendments_exist": _bool(_txt(st, "./*[local-name()='AmendmentsExist'][1]")),
            "ingested_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        })
    out.sort(key=lambda e: (e.get("action_date") or "", e.get("status") or "", e.get("history_line") or ""))
    return out

def parse_rollcalls(root: etree._Element, biennium: str, bill_id: str) -> list[dict]:
    rollcalls = []
    for rc in root.xpath("//*[local-name()='RollCall']"):
        rc_bill_id = _txt(rc, "./*[local-name()='BillId'][1]") or bill_id
        agency = _txt(rc, "./*[local-name()='Agency'][1]")
        motion = _txt(rc, "./*[local-name()='Motion'][1]")
        seq = _int(_txt(rc, "./*[local-name()='SequenceNumber'][1]")) or 0
        vote_date = _date(_txt(rc, "./*[local-name()='VoteDate'][1]"))

        def _count(section):
            return _int(_txt(rc, f"./*[local-name()='{section}Votes'][1]/*[local-name()='Count'][1]")) or 0

        totals = {"yea": _count("Yea"), "nay": _count("Nay"), "absent": _count("Absent"), "excused": _count("Excused")}

        key_src = "|".join([biennium, rc_bill_id, agency or "", motion or "", str(seq), vote_date or ""]).encode("utf-8")
        roll_call_key = hashlib.sha256(key_src).hexdigest()

        votes = []
        for v in rc.xpath("./*[local-name()='Votes'][1]/*[local-name()='Vote']"):
            vote_val = _txt(v, "./*[local-name()='Vote'][1]") or _txt(v, "./*[local-name()='VOte'][1]")
            votes.append({
                "member_id": _int(_txt(v, "./*[local-name()='MemberId'][1]")),
                "name": _txt(v, "./*[local-name()='Name'][1]"),
                "vote": vote_val.strip() if vote_val else None,
            })

        rollcalls.append({
            "roll_call_key": roll_call_key,
            "biennium": biennium,
            "bill_id": rc_bill_id,
            "agency": agency,
            "motion": motion,
            "sequence_number": seq,
            "vote_date": vote_date,
            "totals": totals,
            "votes": votes,
            "ingested_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        })
    return rollcalls

def parse_amendments(root: etree._Element, biennium: str, bill_id: str) -> list[dict]:
    out = []
    for a in root.xpath("//*[local-name()='Amendment']"):
        name = _txt(a, "./*[local-name()='Name'][1]")
        floor_number = _int(_txt(a, "./*[local-name()='FloorNumber'][1]"))
        action_date = _date(_txt(a, "./*[local-name()='FloorActionDate'][1]"))
        sponsor = _txt(a, "./*[local-name()='SponsorName'][1]")

        key_src = "|".join([biennium, bill_id, name or "", str(floor_number or ""), action_date or "", sponsor or ""]).encode("utf-8")
        amendment_key = hashlib.sha256(key_src).hexdigest()

        out.append({
            "amendment_key": amendment_key,
            "biennium": biennium,
            "bill_id": bill_id,
            "bill_number": _int(_txt(a, "./*[local-name()='BillNumber'][1]")),
            "name": name,
            "bill_id_inner": _txt(a, "./*[local-name()='BillId'][1]"),
            "legislative_session": _txt(a, "./*[local-name()='LegislativeSession'][1]"),
            "type": _txt(a, "./*[local-name()='Type'][1]"),
            "floor_number": floor_number,
            "sponsor_name": sponsor,
            "description": _txt(a, "./*[local-name()='Description'][1]"),
            "drafter": _txt(a, "./*[local-name()='Drafter'][1]"),
            "floor_action": _txt(a, "./*[local-name()='FloorAction'][1]"),
            "floor_action_date": action_date,
            "document_exists": _bool(_txt(a, "./*[local-name()='DocumentExists'][1]")),
            "htm_url": _txt(a, "./*[local-name()='HtmUrl'][1]"),
            "pdf_url": _txt(a, "./*[local-name()='PdfUrl'][1]"),
            "agency": _txt(a, "./*[local-name()='Agency'][1]"),
            "ingested_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        })
    return out

def parse_sponsors(root: etree._Element) -> list[dict]:
    # Sponsor schema varies; this keeps MVP robust by grabbing likely fields.
    out = []
    for s in root.xpath("//*[local-name()='Sponsor']"):
        sponsor_type = _txt(s, "./*[local-name()='Type'][1]")
        sponsor_order = _int(_txt(s, "./*[local-name()='Order'][1]"))
        is_primary = _bool(_txt(s, "./*[local-name()='Prime'][1]"))
        if is_primary is None and sponsor_type:
            is_primary = sponsor_type.strip().lower() == "primary"
        out.append({
            "name": _txt(s, "./*[local-name()='Name'][1]") or _txt(s, "./*[local-name()='SponsorName'][1]"),
            "id": _int(_txt(s, "./*[local-name()='Id'][1]") or _txt(s, "./*[local-name()='SponsorId'][1]")),
            "long_name": _txt(s, "./*[local-name()='LongName'][1]"),
            "agency": _txt(s, "./*[local-name()='Agency'][1]"),
            "acronym": _txt(s, "./*[local-name()='Acronym'][1]"),
            "type": sponsor_type,
            "order": sponsor_order,
            "phone": _txt(s, "./*[local-name()='Phone'][1]"),
            "email": _txt(s, "./*[local-name()='Email'][1]"),
            "first_name": _txt(s, "./*[local-name()='FirstName'][1]"),
            "last_name": _txt(s, "./*[local-name()='LastName'][1]"),
            "entity_type": db.infer_sponsor_entity_type({
                "first_name": _txt(s, "./*[local-name()='FirstName'][1]"),
                "last_name": _txt(s, "./*[local-name()='LastName'][1]"),
            }),
            "is_primary": is_primary,
        })
    return [x for x in out if x.get("name")]

def parse_documents(root: etree._Element, biennium: str, bill_id: str) -> list[dict]:
    # Service returns URLs; element names can differ by class.
    out = []
    for d in root.xpath("//*[local-name()='LegislativeDocument']"):
        name = _txt(d, "./*[local-name()='Name'][1]") or _txt(d, "./*[local-name()='DocumentName'][1]")
        htm_url = _txt(d, "./*[local-name()='HtmUrl'][1]") or _txt(d, "./*[local-name()='HtmLink'][1]")
        pdf_url = _txt(d, "./*[local-name()='PdfUrl'][1]") or _txt(d, "./*[local-name()='PdfLink'][1]")
        doc_class = _txt(d, "./*[local-name()='DocumentClass'][1]") or _txt(d, "./*[local-name()='Class'][1]")

        key_src = "|".join([biennium, bill_id, name or "", htm_url or "", pdf_url or ""]).encode("utf-8")
        doc_key = hashlib.sha256(key_src).hexdigest()

        out.append({
            "doc_key": doc_key,
            "biennium": biennium,
            "bill_id": bill_id,
            "document_class": doc_class,
            "name": name,
            "htm_url": htm_url,
            "pdf_url": pdf_url,
            "ingested_at": datetime.utcnow().isoformat(timespec="seconds"),
        })
    return out


def parse_document_classes(root: etree._Element) -> list[str]:
    vals = []
    nodes = root.xpath("//*[local-name()='anyType' or local-name()='string']")
    for n in nodes:
        if n.text is None:
            continue
        s = n.text.strip()
        if s:
            vals.append(s)
    # Preserve order while deduping.
    seen = set()
    out = []
    for v in vals:
        if v in seen:
            continue
        seen.add(v)
        out.append(v)
    return out


def _extract_bill_number_from_text(text: str | None) -> int | None:
    if not text:
        return None
    m = re.search(r"\b(\d{3,5})\b", text)
    if not m:
        return None
    try:
        return int(m.group(1))
    except Exception:
        return None


def parse_documents_by_class(
    root: etree._Element,
    *,
    biennium: str,
    document_class: str,
    bill_lookup: dict[int, str],
) -> tuple[list[dict], int]:
    out = []
    dropped = 0
    known_bill_ids = set(bill_lookup.values())
    for d in root.xpath("//*[local-name()='LegislativeDocument']"):
        name = _txt(d, "./*[local-name()='Name'][1]") or _txt(d, "./*[local-name()='DocumentName'][1]")
        htm_url = _txt(d, "./*[local-name()='HtmUrl'][1]") or _txt(d, "./*[local-name()='HtmLink'][1]")
        pdf_url = _txt(d, "./*[local-name()='PdfUrl'][1]") or _txt(d, "./*[local-name()='PdfLink'][1]")
        doc_class = (
            _txt(d, "./*[local-name()='DocumentClass'][1]")
            or _txt(d, "./*[local-name()='Class'][1]")
            or document_class
        )
        bill_id = _txt(d, "./*[local-name()='BillId'][1]")
        bill_number = _int(_txt(d, "./*[local-name()='BillNumber'][1]"))
        if bill_number is None:
            bill_number = _extract_bill_number_from_text(bill_id) or _extract_bill_number_from_text(name)
        if not bill_id and bill_number is not None:
            bill_id = bill_lookup.get(int(bill_number))
        elif bill_id:
            # Normalize to a known bill_id for FK safety.
            if bill_id not in known_bill_ids:
                inferred_bill_number = _extract_bill_number_from_text(bill_id)
                if inferred_bill_number is not None:
                    bill_id = bill_lookup.get(inferred_bill_number)
        if not bill_id:
            dropped += 1
            continue

        key_src = "|".join([biennium, bill_id, name or "", htm_url or "", pdf_url or ""]).encode("utf-8")
        doc_key = hashlib.sha256(key_src).hexdigest()

        out.append(
            {
                "doc_key": doc_key,
                "biennium": biennium,
                "bill_id": bill_id,
                "document_class": doc_class,
                "name": name,
                "htm_url": htm_url,
                "pdf_url": pdf_url,
                "ingested_at": datetime.utcnow().isoformat(timespec="seconds"),
            }
        )
    return out, dropped


def parse_legislation_info_list(root: etree._Element) -> list[dict]:
    out = []
    for node in root.xpath("//*[local-name()='LegislationInfo']"):
        out.append({
            "biennium": _txt(node, "./*[local-name()='Biennium'][1]"),
            "bill_id": _txt(node, "./*[local-name()='BillId'][1]"),
            "bill_number": _int(_txt(node, "./*[local-name()='BillNumber'][1]")),
            "display_number": _txt(node, "./*[local-name()='DisplayNumber'][1]"),
            "original_agency": _txt(node, "./*[local-name()='OriginalAgency'][1]"),
        })
    return [x for x in out if x.get("biennium") and x.get("bill_id")]


def parse_legislator_members(root: etree._Element, biennium: str) -> list[dict]:
    out = []
    for m in root.xpath("//*[local-name()='Member']"):
        out.append({
            "legislator_id": _int(_txt(m, "./*[local-name()='Id'][1]")),
            "biennium": biennium,
            "name": _txt(m, "./*[local-name()='Name'][1]"),
            "long_name": _txt(m, "./*[local-name()='LongName'][1]"),
            "agency": _txt(m, "./*[local-name()='Agency'][1]"),
            "acronym": _txt(m, "./*[local-name()='Acronym'][1]"),
            "party": _txt(m, "./*[local-name()='Party'][1]"),
            "district": _txt(m, "./*[local-name()='District'][1]"),
            "phone": _txt(m, "./*[local-name()='Phone'][1]"),
            "email": _txt(m, "./*[local-name()='Email'][1]"),
            "first_name": _txt(m, "./*[local-name()='FirstName'][1]"),
            "last_name": _txt(m, "./*[local-name()='LastName'][1]"),
            "is_active": True,
            "last_seen_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        })
    return [x for x in out if x.get("legislator_id") is not None]


def parse_active_committees(root: etree._Element, biennium: str) -> list[dict]:
    out = []
    for c in root.xpath("//*[local-name()='Committee']"):
        out.append({
            "committee_id": _int(_txt(c, "./*[local-name()='Id'][1]")),
            "biennium": biennium,
            "name": _txt(c, "./*[local-name()='Name'][1]"),
            "long_name": _txt(c, "./*[local-name()='LongName'][1]"),
            "agency": _txt(c, "./*[local-name()='Agency'][1]"),
            "acronym": _txt(c, "./*[local-name()='Acronym'][1]"),
            "phone": _txt(c, "./*[local-name()='Phone'][1]"),
            "is_active": True,
            "last_seen_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        })
    return [x for x in out if x.get("committee_id") is not None and x.get("name")]


def parse_active_committee_members(root: etree._Element, committee_id: int, biennium: str) -> list[dict]:
    out = []
    for m in root.xpath("//*[local-name()='Member']"):
        out.append({
            "committee_id": committee_id,
            "legislator_id": _int(_txt(m, "./*[local-name()='Id'][1]")),
            "biennium": biennium,
            "role": _txt(m, "./*[local-name()='Role'][1]"),
            "name": _txt(m, "./*[local-name()='Name'][1]"),
            "long_name": _txt(m, "./*[local-name()='LongName'][1]"),
            "agency": _txt(m, "./*[local-name()='Agency'][1]"),
            "acronym": _txt(m, "./*[local-name()='Acronym'][1]"),
            "party": _txt(m, "./*[local-name()='Party'][1]"),
            "district": _txt(m, "./*[local-name()='District'][1]"),
            "phone": _txt(m, "./*[local-name()='Phone'][1]"),
            "email": _txt(m, "./*[local-name()='Email'][1]"),
            "first_name": _txt(m, "./*[local-name()='FirstName'][1]"),
            "last_name": _txt(m, "./*[local-name()='LastName'][1]"),
            "is_active": True,
            "last_seen_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        })
    return [x for x in out if x.get("legislator_id") is not None]


def _parse_biennium_bounds(biennium: str) -> tuple[int, int] | None:
    m = re.match(r"^(\d{4})-(\d{2})$", biennium or "")
    if not m:
        return None
    start = int(m.group(1))
    end = (start // 100) * 100 + int(m.group(2))
    if end < start:
        end += 100
    return start, end


def _infer_biennium_from_date(meeting_date: str | None, biennia: set[str]) -> str | None:
    if not meeting_date or not biennia:
        return None
    try:
        year = datetime.fromisoformat(meeting_date).year
    except Exception:
        try:
            year = int(meeting_date[:4])
        except Exception:
            return None
    matches = []
    for b in biennia:
        bounds = _parse_biennium_bounds(b)
        if not bounds:
            continue
        start, end = bounds
        if start <= year <= end:
            matches.append((start, b))
    if not matches:
        return None
    matches.sort()
    return matches[-1][1]


def _extract_bill_number_from_bill_id(bill_id: str | None) -> int | None:
    if not bill_id:
        return None
    m = re.search(r"(\d{3,5})", bill_id)
    if not m:
        return None
    try:
        return int(m.group(1))
    except Exception:
        return None


def parse_committee_meetings(root: etree._Element, biennia: set[str], source_endpoint: str) -> tuple[list[dict], list[dict]]:
    meetings = []
    meeting_committees = []
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for m in root.xpath("//*[local-name()='CommitteeMeeting']"):
        agenda_id = _int(_txt(m, "./*[local-name()='AgendaId'][1]"))
        if agenda_id is None:
            continue
        meeting_date = _datetime(_txt(m, "./*[local-name()='Date'][1]"))
        biennium = _infer_biennium_from_date(meeting_date, biennia)
        agency = _txt(m, "./*[local-name()='Agency'][1]")
        meetings.append({
            "agenda_id": agenda_id,
            "biennium": biennium,
            "agency": agency,
            "meeting_date": meeting_date,
            "cancelled": _bool(_txt(m, "./*[local-name()='Cancelled'][1]")),
            "revised_at": _datetime(_txt(m, "./*[local-name()='RevisedDate'][1]")),
            "committee_type": _txt(m, "./*[local-name()='CommitteeType'][1]"),
            "source_endpoint": source_endpoint,
            "ingested_at": now_iso,
        })
        for c in m.xpath("./*[local-name()='Committees'][1]/*[local-name()='Committee']"):
            committee_id = _int(_txt(c, "./*[local-name()='Id'][1]"))
            if committee_id is None:
                continue
            meeting_committees.append({
                "agenda_id": agenda_id,
                "committee_id": committee_id,
                "biennium": biennium,
                "agency": agency,
                "committee_name": _txt(c, "./*[local-name()='Name'][1]"),
                "committee_acronym": _txt(c, "./*[local-name()='Acronym'][1]"),
            })
    return meetings, meeting_committees


def parse_committee_meeting_items(
    root: etree._Element,
    agenda_id: int,
    biennium: str | None,
    source_endpoint: str,
) -> list[dict]:
    out = []
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for i in root.xpath("//*[local-name()='CommitteeMeetingItem']"):
        item_agenda_id = _int(_txt(i, "./*[local-name()='AgendaId'][1]")) or agenda_id
        bill_id = _txt(i, "./*[local-name()='BillId'][1]")
        hearing_type = _txt(i, "./*[local-name()='HearingType'][1]")
        hearing_type_desc = _txt(i, "./*[local-name()='HearingTypeDescription'][1]")
        key_src = "|".join(
            [
                str(item_agenda_id),
                bill_id or "",
                hearing_type or "",
                hearing_type_desc or "",
                source_endpoint,
            ]
        ).encode("utf-8")
        out.append({
            "item_key": hashlib.sha256(key_src).hexdigest(),
            "agenda_id": item_agenda_id,
            "biennium": biennium,
            "bill_id": bill_id,
            "bill_number": _extract_bill_number_from_bill_id(bill_id),
            "hearing_type": hearing_type,
            "hearing_type_description": hearing_type_desc,
            "source_endpoint": source_endpoint,
            "ingested_at": now_iso,
        })
    return out


def parse_recap_categories(
    root: etree._Element,
    *,
    biennium: str,
    bill_number: int,
    bill_id: str | None,
) -> list[dict]:
    out = []
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for r in root.xpath("//*[local-name()='LegislationRecapCategories']"):
        action_date = _date(_txt(r, "./*[local-name()='ActionDate'][1]"))
        category = _txt(r, "./*[local-name()='Category'][1]")
        history_text = _txt(r, "./*[local-name()='HistoryText'][1]")
        agency = _txt(r, "./*[local-name()='Agency'][1]")
        key_src = "|".join(
            [
                biennium,
                bill_id or "",
                str(bill_number),
                action_date or "",
                category or "",
                history_text or "",
            ]
        ).encode("utf-8")
        out.append(
            {
                "category_key": hashlib.sha256(key_src).hexdigest(),
                "biennium": biennium,
                "bill_id": bill_id,
                "bill_number": bill_number,
                "action_date": action_date,
                "category": category,
                "history_text": history_text,
                "agency": agency,
                "source_endpoint": "GetLegislationHistoricalRecapCategoriesByLegislationNumber",
                "ingested_at": now_iso,
            }
        )
    return out


def _outcome_key(biennium: str, bill_id: str, outcome_type: str) -> str:
    return hashlib.sha256(f"{biennium}|{bill_id}|{outcome_type}".encode("utf-8")).hexdigest()


def _latest_status_date_for_outcome(conn, biennium: str, bill_id: str, outcome_type: str) -> str | None:
    if outcome_type == "governor_signed":
        where = "LOWER(COALESCE(history_line,'')) LIKE '%governor signed%'"
    elif outcome_type == "governor_vetoed":
        where = "veto = 1 OR LOWER(COALESCE(history_line,'')) LIKE '%veto%'"
    else:  # governor_partial_veto
        where = "partial_veto = 1 OR LOWER(COALESCE(history_line,'')) LIKE '%partial veto%'"
    row = conn.execute(
        f"""
        SELECT MAX(action_date) AS dt
        FROM bill_status_events
        WHERE biennium = ? AND bill_id = ? AND ({where})
        """,
        (biennium, bill_id),
    ).fetchone()
    return row["dt"] if row and row["dt"] else None


def ingest_governor_outcomes(conn, biennia: set[str]) -> int:
    endpoint_specs = [
        ("governor_signed", "GetLegislationGovernorSigned", get_governor_signed_root),
        ("governor_vetoed", "GetLegislationGovernorVeto", get_governor_veto_root),
        ("governor_partial_veto", "GetLegislationGovernorPartialVeto", get_governor_partial_veto_root),
    ]
    rows = []
    for biennium in sorted(biennia):
        for agency in ("House", "Senate"):
            for outcome_type, endpoint_name, fn in endpoint_specs:
                print(f"  [governor] {biennium} {agency} {outcome_type}...")
                try:
                    root = fn(biennium, agency)
                    infos = parse_legislation_info_list(root)
                except Exception as e:
                    print(f"  [WARN] governor {biennium} {agency} {outcome_type} failed ({e}), skipping")
                    db.log_ingest_issue(conn, stage="governor_outcomes", biennium=biennium, message=f"{endpoint_name} {agency} error: {e}")
                    continue
                for info in infos:
                    rows.append({
                        "outcome_key": _outcome_key(info["biennium"], info["bill_id"], outcome_type),
                        "biennium": info["biennium"],
                        "bill_id": info["bill_id"],
                        "bill_number": info.get("bill_number"),
                        "outcome_type": outcome_type,
                        "outcome_date": _latest_status_date_for_outcome(conn, info["biennium"], info["bill_id"], outcome_type),
                        "source_endpoint": endpoint_name,
                        "source_detail": f"agency={agency}",
                        "ingested_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    })
    if rows:
        db.upsert_bill_outcomes(conn, rows)
    return len(rows)


def ingest_rejected_heuristic_outcomes(conn, biennia: set[str]) -> int:
    rows = []
    for biennium in sorted(biennia):
        event_rows = conn.execute(
            """
            SELECT e.biennium, e.bill_id, b.bill_number, e.action_date, e.status, e.history_line
            FROM bill_status_events e
            JOIN bills b ON b.biennium = e.biennium AND b.bill_id = e.bill_id
            WHERE e.biennium = ?
              AND (
                LOWER(COALESCE(e.history_line,'')) LIKE '%do not pass%'
                OR LOWER(COALESCE(e.history_line,'')) LIKE '%failed%'
                OR LOWER(COALESCE(e.history_line,'')) LIKE '%rejected%'
                OR LOWER(COALESCE(e.history_line,'')) LIKE '%without recommendation%'
                OR LOWER(COALESCE(e.status,'')) LIKE '%failed%'
                OR LOWER(COALESCE(e.status,'')) LIKE '%rejected%'
              )
            ORDER BY e.bill_id, COALESCE(e.action_date,'') DESC
            """,
            (biennium,),
        ).fetchall()
        seen_bill_ids = set()
        for row in event_rows:
            bill_id = row["bill_id"]
            if bill_id in seen_bill_ids:
                continue
            seen_bill_ids.add(bill_id)
            rows.append({
                "outcome_key": _outcome_key(row["biennium"], bill_id, "rejected_heuristic"),
                "biennium": row["biennium"],
                "bill_id": bill_id,
                "bill_number": row["bill_number"],
                "outcome_type": "rejected_heuristic",
                "outcome_date": row["action_date"],
                "source_endpoint": "status_heuristic",
                "source_detail": row["history_line"] or row["status"],
                "ingested_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            })
    if rows:
        db.upsert_bill_outcomes(conn, rows)
    return len(rows)


def remove_rejected_heuristic_outcomes(conn, biennia: set[str]) -> int:
    removed = 0
    for biennium in sorted(biennia):
        cur = conn.execute(
            """
            DELETE FROM bill_outcomes
            WHERE biennium = ? AND outcome_type = 'rejected_heuristic'
            """,
            (biennium,),
        )
        removed += cur.rowcount if cur.rowcount is not None else 0
    return removed


def ingest_legislator_roster(conn, biennia: set[str]) -> int:
    rows = []
    for biennium in sorted(biennia):
        print(f"  [legislators] fetching roster for {biennium}...")
        try:
            root = get_legislator_roster_root(biennium)
            rows.extend(parse_legislator_members(root, biennium))
        except Exception as e:
            print(f"  [WARN] legislator roster {biennium} failed ({e}), skipping")
            db.log_ingest_issue(conn, stage="legislator_roster", biennium=biennium, message=f"GetLegislators error: {e}")
    if rows:
        db.upsert_legislators(conn, rows)
    return len(rows)


def ingest_committees_and_members(conn, biennia: set[str]) -> tuple[int, int]:
    print(f"  [committees] fetching active committees...")
    try:
        committees_root = get_active_committees_root()
    except Exception as e:
        print(f"  [WARN] get_active_committees failed ({e}), skipping committees entirely")
        db.log_ingest_issue(conn, stage="committees", message=f"GetActiveCommittees error: {e}")
        return 0, 0
    committees = []
    memberships = []
    for biennium in sorted(biennia):
        parsed = parse_active_committees(committees_root, biennium)
        committees.extend(parsed)
        print(f"  [committees] fetching members for {len(parsed)} committees ({biennium})...")
        for committee in parsed:
            agency = committee.get("agency")
            committee_name = committee.get("name")
            committee_id = committee.get("committee_id")
            if not agency or not committee_name or committee_id is None:
                continue
            print(f"    [committee members] {agency} {committee_name}...")
            try:
                members_root = get_active_committee_members_root(agency, committee_name)
                parsed_members = parse_active_committee_members(members_root, committee_id, biennium)
            except Exception as e:
                print(f"    [WARN] committee members {agency} {committee_name} failed ({e}), skipping")
                db.log_ingest_issue(conn, stage="committee_members", biennium=biennium, message=f"GetActiveCommitteeMembers {agency} {committee_name} error: {e}")
                continue
            if not parsed_members:
                db.log_ingest_issue(
                    conn,
                    stage="committee_members",
                    biennium=biennium,
                    bill_number=None,
                    bill_id=None,
                    message=f"No active members returned for {agency} {committee_name} ({committee_id})",
                )
            memberships.extend(parsed_members)
    if committees:
        db.upsert_committees(conn, committees)
    if memberships:
        # Committee member rosters can include IDs not present in SponsorService roster.
        # Seed missing legislator rows so membership FK inserts succeed without clobbering existing records.
        seed_rows = []
        seen_ids = set()
        for m in memberships:
            legislator_id = m.get("legislator_id")
            if legislator_id is None or legislator_id in seen_ids:
                continue
            seen_ids.add(legislator_id)
            seed_rows.append(
                (
                    legislator_id,
                    m.get("biennium"),
                    m.get("name"),
                    m.get("long_name"),
                    m.get("agency"),
                    m.get("acronym"),
                    m.get("party"),
                    m.get("district"),
                    m.get("phone"),
                    m.get("email"),
                    m.get("first_name"),
                    m.get("last_name"),
                    1,
                    m.get("last_seen_at") or datetime.now(timezone.utc).isoformat(timespec="seconds"),
                )
            )
        conn.executemany(
            """
            INSERT OR IGNORE INTO legislators (
              legislator_id, biennium, name, long_name, agency, acronym, party, district,
              phone, email, first_name, last_name, is_active, last_seen_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            seed_rows,
        )
    if memberships:
        db.upsert_committee_memberships(conn, memberships)
    return len(committees), len(memberships)


def ingest_committee_meetings_and_items(
    conn,
    *,
    biennia: set[str],
    begin_date: str,
    end_date: str,
    changed_since_date: str,
) -> tuple[int, int, int]:
    meetings = []
    meeting_committees = []
    try:
        root = get_committee_meetings_root(begin_date, end_date)
        m1, mc1 = parse_committee_meetings(root, biennia, "GetCommitteeMeetings")
        meetings.extend(m1)
        meeting_committees.extend(mc1)
    except Exception as e:
        print(f"  [WARN] get_committee_meetings failed ({e}), skipping")
        db.log_ingest_issue(conn, stage="committee_meetings", message=f"GetCommitteeMeetings error: {e}")

    try:
        revised_root = get_revised_committee_meetings_root(changed_since_date)
        m2, mc2 = parse_committee_meetings(revised_root, biennia, "GetRevisedCommitteeMeetings")
        meetings.extend(m2)
        meeting_committees.extend(mc2)
    except Exception as e:
        print(f"  [WARN] get_revised_committee_meetings failed ({e}), skipping")
        db.log_ingest_issue(conn, stage="committee_meetings", message=f"GetRevisedCommitteeMeetings error: {e}")

    # Seed committees discovered only via meetings so FK integrity is preserved.
    committee_seed_rows = []
    seen_committee_ids = set()
    for c in meeting_committees:
        committee_id = c.get("committee_id")
        if committee_id is None or committee_id in seen_committee_ids:
            continue
        seen_committee_ids.add(committee_id)
        committee_seed_rows.append({
            "committee_id": committee_id,
            "biennium": c.get("biennium"),
            "name": c.get("committee_name") or f"Committee {committee_id}",
            "long_name": c.get("committee_name"),
            "agency": c.get("agency"),
            "acronym": c.get("committee_acronym"),
            "is_active": True,
            "last_seen_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        })
    if committee_seed_rows:
        db.upsert_committees(conn, committee_seed_rows)

    if meetings:
        db.upsert_committee_meetings(conn, meetings)
    if meeting_committees:
        db.upsert_committee_meeting_committees(conn, meeting_committees)

    agenda_biennium = {}
    for m in meetings:
        if m.get("agenda_id") is None:
            continue
        agenda_biennium[m["agenda_id"]] = m.get("biennium")

    total_agendas = len(set(agenda_biennium.keys()))
    print(f"  [meetings] fetching items for {total_agendas} agendas...")
    items = []
    for idx, agenda_id in enumerate(sorted(set(agenda_biennium.keys())), 1):
        if idx % 50 == 0 or idx == total_agendas:
            print(f"    [meeting items] {idx}/{total_agendas} agendas processed...")
        try:
            items_root = get_committee_meeting_items_root(agenda_id)
        except Exception as e:
            print(f"    [WARN] meeting items agenda_id={agenda_id} failed ({e}), skipping")
            db.log_ingest_issue(conn, stage="committee_meeting_items", message=f"GetCommitteeMeetingItems agenda_id={agenda_id} error: {e}")
            continue
        parsed_items = parse_committee_meeting_items(
            items_root,
            agenda_id=agenda_id,
            biennium=agenda_biennium.get(agenda_id),
            source_endpoint="GetCommitteeMeetingItems",
        )
        if not parsed_items:
            db.log_ingest_issue(
                conn,
                stage="committee_meeting_items",
                biennium=agenda_biennium.get(agenda_id),
                message=f"No committee meeting items for agenda_id={agenda_id}",
            )
        items.extend(parsed_items)
    if items:
        db.upsert_committee_meeting_items(conn, items)
    return len(meetings), len(meeting_committees), len(items)


def ingest_documents_by_class(conn, *, biennia: set[str]) -> tuple[int, int, int]:
    if not biennia:
        return 0, 0, 0
    inserted = 0
    dropped = 0
    calls = 0
    for biennium in sorted(biennia):
        classes = []
        try:
            classes_root = get_document_classes_root(biennium)
            classes = parse_document_classes(classes_root)
        except Exception as exc:
            db.log_ingest_issue(
                conn,
                stage="documents_by_class_classes",
                biennium=biennium,
                message=f"GetDocumentClasses failed: {exc}",
            )
        if not classes:
            rows_classes = conn.execute(
                """
                SELECT DISTINCT document_class
                FROM documents
                WHERE biennium = ?
                  AND document_class IS NOT NULL AND TRIM(document_class) <> ''
                ORDER BY document_class
                """,
                (biennium,),
            ).fetchall()
            classes = [r["document_class"] for r in rows_classes if r["document_class"]]
        if not classes:
            db.log_ingest_issue(
                conn,
                stage="documents_by_class_classes",
                biennium=biennium,
                message="No document classes available from API or local fallback",
            )
            continue

        rows = conn.execute(
            """
            SELECT bill_number, bill_id
            FROM bills
            WHERE biennium = ? AND bill_number IS NOT NULL
            ORDER BY bill_number, LENGTH(bill_id), bill_id
            """,
            (biennium,),
        ).fetchall()
        bill_lookup: dict[int, str] = {}
        for r in rows:
            bill_number = r["bill_number"]
            if bill_number is None:
                continue
            bn = int(bill_number)
            if bn not in bill_lookup:
                bill_lookup[bn] = r["bill_id"]

        print(f"  [docs by class] fetching {len(classes)} document classes for {biennium}...")
        for document_class in classes:
            print(f"    [docs by class] {biennium} '{document_class}'...")
            try:
                root = get_all_documents_by_class_root(biennium, document_class)
            except Exception as exc:
                try:
                    root = get_documents_by_class_root(biennium, document_class)
                except Exception as exc2:
                    db.log_ingest_issue(
                        conn,
                        stage="documents_by_class",
                        biennium=biennium,
                        message=(
                            f"GetAllDocumentsByClass/GetDocumentsByClass failed "
                            f"for class '{document_class}': {exc2}"
                        ),
                    )
                    continue
            parsed, dropped_count = parse_documents_by_class(
                root,
                biennium=biennium,
                document_class=document_class,
                bill_lookup=bill_lookup,
            )
            calls += 1
            dropped += dropped_count
            if parsed:
                db.upsert_documents(conn, parsed)
                inserted += len(parsed)
    if dropped:
        db.log_ingest_issue(
            conn,
            stage="documents_by_class",
            message=f"Dropped {dropped} class documents with unmapped bill_id",
        )
    return inserted, dropped, calls


def _biennium_window(biennium: str) -> tuple[str, str]:
    """Valid activity window for a biennium: Dec 1 of the preceding year
    (prefiling) through Dec 31 of the second year."""
    start_year = int(biennium[:4])
    return (f"{start_year - 1}-12-01", f"{start_year + 1}-12-31")


def ingest_recap_categories(conn, *, biennia: set[str], begin_date: str, end_date: str) -> int:
    # NOTE: begin_date/end_date (the run's status range) are deliberately NOT
    # used here. The recap endpoint queries by bill NUMBER, and WA reuses bill
    # numbers across biennia — passing a range from another biennium makes the
    # API return that other biennium's events, which then get stored under the
    # wrong biennium (this contaminated 46% of 2025-26 categories during the
    # 2023-24 backfill). Each bill is fetched with its own biennium's window.
    rows = []
    bills = conn.execute(
        """
        SELECT biennium, bill_id, bill_number
        FROM bills
        WHERE biennium IN ({})
        ORDER BY biennium, bill_number, bill_id
        """.format(",".join("?" for _ in sorted(biennia))),
        tuple(sorted(biennia)),
    ).fetchall() if biennia else []
    total_bills = len(bills)
    print(f"  [recap categories] fetching for {total_bills} bills...")
    for bill_idx, b in enumerate(bills, 1):
        if bill_idx % 200 == 0 or bill_idx == total_bills:
            print(f"    [recap categories] {bill_idx}/{total_bills}...")
        biennium = b["biennium"]
        bill_number = b["bill_number"]
        bill_id = b["bill_id"]
        if bill_number is None:
            continue
        try:
            window_begin, window_end = _biennium_window(biennium)
            root = get_legislation_historical_recap_categories_root(
                biennium,
                str(int(bill_number)),
                window_begin,
                window_end,
            )
            parsed = parse_recap_categories(
                root,
                biennium=biennium,
                bill_number=int(bill_number),
                bill_id=bill_id,
            )
            rows.extend(parsed)
        except Exception as e:
            print(f"    [WARN] recap categories {biennium} bill {bill_number} failed ({e}), skipping")
            db.log_ingest_issue(conn, stage="recap_categories", biennium=biennium, bill_number=bill_number, bill_id=bill_id, message=f"GetRecapCategories error: {e}")
    if rows:
        db.upsert_bill_categories(conn, rows)
    return len(rows)


def reconcile_missing_status_events(
    conn,
    *,
    biennia: set[str],
    begin_date: str,
    end_date: str,
) -> tuple[int, int]:
    billnumber_event_rows = 0
    daterange_event_rows = 0
    for biennium in sorted(biennia):
        known_bill_ids = {
            r["bill_id"]
            for r in conn.execute(
                "SELECT bill_id FROM bills WHERE biennium = ?",
                (biennium,),
            ).fetchall()
            if r["bill_id"]
        }
        missing = conn.execute(
            """
            SELECT b.bill_number
            FROM bills b
            LEFT JOIN bill_status_events e
              ON e.biennium = b.biennium AND e.bill_id = b.bill_id
            WHERE b.biennium = ?
            GROUP BY b.bill_number
            HAVING COUNT(e.event_key) = 0
            """,
            (biennium,),
        ).fetchall()
        print(f"  [reconcile status] {len(missing)} bills missing status events for {biennium}...")
        for row in missing:
            bill_number = row["bill_number"]
            if bill_number is None:
                continue
            print(f"    [reconcile status] fetching by bill number {bill_number}...")
            try:
                root = get_status_changes_by_bill_number_root(
                    biennium,
                    str(int(bill_number)),
                    begin_date,
                    end_date,
                )
                events = parse_status_events(root, biennium)
            except Exception as e:
                print(f"    [WARN] reconcile status bill {bill_number} failed ({e}), skipping")
                db.log_ingest_issue(conn, stage="status_reconcile_billnumber", biennium=biennium, bill_number=bill_number, message=f"GetStatusChangesByBillNumber error: {e}")
                continue
            if events:
                filtered = [e for e in events if e.get("bill_id") in known_bill_ids]
                dropped = len(events) - len(filtered)
                if dropped:
                    db.log_ingest_issue(
                        conn,
                        stage="status_reconcile_billnumber",
                        biennium=biennium,
                        message=f"Dropped {dropped} status events for unknown bill_ids",
                    )
                if filtered:
                    db.insert_status_events(conn, filtered)
                    billnumber_event_rows += len(filtered)

        print(f"  [reconcile status] fetching date range events for {biennium}...")
        try:
            date_range_root = get_status_changes_by_date_range_root(biennium, begin_date, end_date)
            date_range_events = parse_status_events(date_range_root, biennium)
        except Exception as e:
            print(f"  [WARN] reconcile status date range {biennium} failed ({e}), skipping")
            db.log_ingest_issue(conn, stage="status_reconcile_daterange", biennium=biennium, message=f"GetStatusChangesByDateRange error: {e}")
            date_range_events = []
        if date_range_events:
            filtered = [e for e in date_range_events if e.get("bill_id") in known_bill_ids]
            dropped = len(date_range_events) - len(filtered)
            if dropped:
                db.log_ingest_issue(
                    conn,
                    stage="status_reconcile_daterange",
                    biennium=biennium,
                    message=f"Dropped {dropped} status events for unknown bill_ids",
                )
            if filtered:
                db.insert_status_events(conn, filtered)
                daterange_event_rows += len(filtered)
    return billnumber_event_rows, daterange_event_rows


def run_data_quality_checks(conn, *, biennia: set[str]) -> dict:
    metrics = {}
    hard_failures = []
    soft_warnings = []

    for biennium in sorted(biennia):
        # Initiatives to the legislature (HI/SI, e.g. "SI IL26-638") follow the
        # citizen-initiative process, not chamber readings, so they legitimately
        # have no status events and are exempt from this hard check.
        bills_missing_status = conn.execute(
            """
            SELECT COUNT(*) AS n
            FROM (
              SELECT b.bill_number
              FROM bills b
              LEFT JOIN bill_status_events e
                ON e.biennium = b.biennium AND e.bill_id = b.bill_id
              WHERE b.biennium = ?
                AND b.bill_id NOT LIKE 'HI %'
                AND b.bill_id NOT LIKE 'SI %'
              GROUP BY b.bill_number
              HAVING COUNT(e.event_key) = 0
            )
            """,
            (biennium,),
        ).fetchone()["n"]
        metrics[f"{biennium}:bills_missing_status_events"] = bills_missing_status
        if bills_missing_status > 0:
            hard_failures.append(
                f"{biennium}: {bills_missing_status} bill families missing status events"
            )

        bills_missing_categories = conn.execute(
            """
            SELECT COUNT(*) AS n
            FROM (
              SELECT b.bill_number
              FROM bills b
              LEFT JOIN bill_categories bc
                ON bc.biennium = b.biennium AND bc.bill_number = b.bill_number
              WHERE b.biennium = ?
              GROUP BY b.bill_number
              HAVING COUNT(bc.category_key) = 0
            )
            """,
            (biennium,),
        ).fetchone()["n"]
        metrics[f"{biennium}:bills_missing_categories"] = bills_missing_categories
        if bills_missing_categories > 0:
            soft_warnings.append(
                f"{biennium}: {bills_missing_categories} bill families missing categories"
            )

        sponsor_ids_missing_roster = conn.execute(
            """
            SELECT COUNT(*) AS n
            FROM (
              SELECT DISTINCT sponsor_id
              FROM sponsors
              WHERE biennium = ? AND sponsor_entity_type = 'legislator'
            ) s
            LEFT JOIN legislators l ON l.legislator_id = s.sponsor_id
            WHERE l.legislator_id IS NULL
            """,
            (biennium,),
        ).fetchone()["n"]
        metrics[f"{biennium}:sponsor_legislator_ids_missing_roster"] = sponsor_ids_missing_roster
        if sponsor_ids_missing_roster > 0:
            hard_failures.append(
                f"{biennium}: {sponsor_ids_missing_roster} sponsor legislator IDs missing roster rows"
            )

        agendas_without_items = conn.execute(
            """
            SELECT COUNT(*) AS n
            FROM (
              SELECT cm.agenda_id
              FROM committee_meetings cm
              LEFT JOIN committee_meeting_items cmi ON cmi.agenda_id = cm.agenda_id
              WHERE cm.biennium = ?
              GROUP BY cm.agenda_id
              HAVING COUNT(cmi.item_key) = 0
            )
            """,
            (biennium,),
        ).fetchone()["n"]
        metrics[f"{biennium}:agendas_without_items"] = agendas_without_items
        if agendas_without_items > 0:
            soft_warnings.append(
                f"{biennium}: {agendas_without_items} committee agendas without items (often cancelled/non-bill)"
            )

    for msg in hard_failures:
        db.log_ingest_issue(conn, stage="dq_hard_fail", message=msg)
    for msg in soft_warnings:
        db.log_ingest_issue(conn, stage="dq_soft_warn", message=msg)

    return {"metrics": metrics, "hard_failures": hard_failures, "soft_warnings": soft_warnings}


# ---------- orchestrator ----------
def ingest_since(db_path: str, since_date: str, status_begin: str, status_end: str, start_from_bill: str | None = None) -> None:
    conn = db.connect(db_path)
    db.init_db(conn)
    run_id = db.start_ingest_run(
        conn,
        mode="since",
        since_date=since_date,
        status_begin=status_begin,
        status_end=status_end,
    )
    conn.commit()

    try:
        introduced_root = get_legislation_introduced_since_root(since_date)
        legs = introduced_root.xpath("//*[local-name()='Legislation']")
        print(f"Discovered {len(legs)} variant items since {since_date}")
        seen_biennia: set[str] = set()

        # Group discovered variants by (biennium, bill_number) so we only
        # make bill-number-scoped API calls once per unique bill.
        bill_groups: dict[tuple[str, str], list[str]] = {}
        for leg in legs:
            biennium = _txt(leg, "./*[local-name()='Biennium'][1]")
            bill_number = _txt(leg, "./*[local-name()='BillNumber'][1]")
            bill_id_seed = _txt(leg, "./*[local-name()='BillId'][1]")
            if not biennium or not bill_number or not bill_id_seed:
                continue
            seen_biennia.add(biennium)
            key = (biennium, bill_number)
            if key not in bill_groups:
                bill_groups[key] = []
            bill_groups[key].append(bill_id_seed)

        total_variants = sum(len(v) for v in bill_groups.values())
        print(f"Grouped into {len(bill_groups)} unique bills ({total_variants} variants)")

        if start_from_bill:
            print(f"Resuming from bill number {start_from_bill} (skipping earlier bills)")

        variant_idx = 0
        for group_idx, ((biennium, bill_number), variant_ids) in enumerate(bill_groups.items(), 1):
            # Skip bills before the resume point, but keep variant_idx accurate
            # Still track seen_biennia so enrichment phases run correctly
            seen_biennia.add(biennium)
            if start_from_bill and int(bill_number) < int(start_from_bill):
                variant_idx += len(variant_ids)
                continue

            # ---- Bill-number-scoped API calls (once per unique bill) ----
            try:
                full_leg_root = get_legislation_root(biennium, bill_number)
                all_legs = full_leg_root.xpath("//*[local-name()='Legislation']")
            except Exception as e:
                print(f"[WARN] {biennium} {bill_number}: get_legislation failed ({e}), skipping bill group")
                db.log_ingest_issue(conn, stage="get_legislation", biennium=biennium, bill_number=bill_number, bill_id=bill_number, message=f"GetLegislation API error: {e}")
                variant_idx += len(variant_ids)
                continue
            bill_map = {}
            for item in all_legs:
                parsed = parse_legislation_summary_node(item)
                if parsed.get("bill_id"):
                    bill_map[parsed["bill_id"]] = parsed
                    db.upsert_bill(conn, parsed)

            try:
                cur_root = get_current_status_root(biennium, bill_number)
                cur = parse_current_status(cur_root)
            except Exception as e:
                print(f"[WARN] {biennium} {bill_number}: get_current_status failed ({e}), using empty status")
                db.log_ingest_issue(conn, stage="current_status", biennium=biennium, bill_number=bill_number, bill_id=bill_number, message=f"GetCurrentStatus API error: {e}")
                cur = {}

            try:
                rc_root = get_rollcalls_root(biennium, bill_number)
            except Exception as e:
                print(f"[WARN] {biennium} {bill_number}: get_rollcalls failed ({e}), skipping roll calls")
                db.log_ingest_issue(conn, stage="roll_calls", biennium=biennium, bill_number=bill_number, bill_id=bill_number, message=f"GetRollCalls API error: {e}")
                rc_root = None

            try:
                am_root = get_amendments_root(biennium, bill_number)
            except Exception as e:
                print(f"[WARN] {biennium} {bill_number}: get_amendments failed ({e}), skipping amendments")
                db.log_ingest_issue(conn, stage="amendments", biennium=biennium, bill_number=bill_number, bill_id=bill_number, message=f"GetAmendments API error: {e}")
                am_root = None
            try:
                doc_root = get_documents_root(biennium, bill_number)
            except Exception as e:
                print(f"[WARN] {biennium} {bill_number}: documents fetch failed ({e}), skipping documents")
                db.log_ingest_issue(
                    conn,
                    stage="documents",
                    biennium=biennium,
                    bill_number=bill_number,
                    bill_id=bill_number,
                    message=f"GetDocuments API error: {e}",
                )
                doc_root = None

            # ---- Per-variant processing ----
            for bill_id_seed in variant_ids:
                variant_idx += 1
                bill = bill_map.get(bill_id_seed)
                if not bill:
                    message = (
                        "No matching BillId in GetLegislation response "
                        f"(bill_number={bill_number}, expected={bill_id_seed})"
                    )
                    print(f"[WARN] {biennium} {message}")
                    db.log_ingest_issue(
                        conn,
                        stage="get_legislation",
                        biennium=biennium,
                        bill_number=bill_number,
                        bill_id=bill_id_seed,
                        message=message,
                    )
                    continue

                bill_id = bill["bill_id"]

                print(f"[{variant_idx}/{total_variants}] ({group_idx}/{len(bill_groups)}) {biennium} {bill_id}")

                # Current status — reuse fetched response, upsert per variant
                if not cur.get("status") and not cur.get("action_date"):
                    db.log_ingest_issue(
                        conn,
                        stage="current_status",
                        biennium=biennium,
                        bill_number=bill_number,
                        bill_id=bill_id,
                        message="Current status response missing status and action_date",
                    )
                db.upsert_current_status(conn, biennium, bill_id, cur)

                # Status events — truly per-variant (API takes bill_id)
                try:
                    ev_root = get_status_changes_by_bill_id_root(biennium, bill_id, status_begin, status_end)
                    events = parse_status_events(ev_root, biennium)
                except Exception as e:
                    print(f"[WARN] {biennium} {bill_id}: get_status_changes failed ({e}), skipping status events")
                    db.log_ingest_issue(conn, stage="status_events", biennium=biennium, bill_number=bill_number, bill_id=bill_id, message=f"GetStatusChanges API error: {e}")
                    events = []
                if not events:
                    db.log_ingest_issue(
                        conn,
                        stage="status_events",
                        biennium=biennium,
                        bill_number=bill_number,
                        bill_id=bill_id,
                        message="No status events returned",
                    )
                db.insert_status_events(conn, events)

                # Sponsors — truly per-variant (API takes bill_id)
                try:
                    sp_root = get_sponsors_root(biennium, bill_id)
                    sponsors = parse_sponsors(sp_root)
                except Exception as e:
                    print(f"[WARN] {biennium} {bill_id}: get_sponsors failed ({e}), skipping sponsors")
                    db.log_ingest_issue(conn, stage="sponsors", biennium=biennium, bill_number=bill_number, bill_id=bill_id, message=f"GetSponsors API error: {e}")
                    sponsors = []
                missing_ids = [s for s in sponsors if s.get("id") is None]
                if missing_ids:
                    db.log_ingest_issue(
                        conn,
                        stage="sponsors",
                        biennium=biennium,
                        bill_number=bill_number,
                        bill_id=bill_id,
                        message=f"Sponsors missing id: {len(missing_ids)}",
                    )
                sponsors = [s for s in sponsors if s.get("id") is not None]
                if not sponsors:
                    db.log_ingest_issue(
                        conn,
                        stage="sponsors",
                        biennium=biennium,
                        bill_number=bill_number,
                        bill_id=bill_id,
                        message="No sponsors returned",
                    )
                db.upsert_sponsors(conn, biennium, bill_id, sponsors)

                # Roll calls + votes — reuse fetched XML, parse per variant
                rollcalls = parse_rollcalls(rc_root, biennium, bill_id) if rc_root is not None else []
                if not rollcalls:
                    db.log_ingest_issue(
                        conn,
                        stage="roll_calls",
                        biennium=biennium,
                        bill_number=bill_number,
                        bill_id=bill_id,
                        message="No roll calls returned",
                    )
                db.upsert_rollcalls(conn, rollcalls)
                db.upsert_votes(conn, rollcalls)
                db.refresh_sponsor_entity_types(conn, biennium=biennium, bill_id=bill_id)

                # Amendments — reuse fetched XML, parse per variant
                amendments = parse_amendments(am_root, biennium, bill_id) if am_root is not None else []
                if not amendments:
                    db.log_ingest_issue(
                        conn,
                        stage="amendments",
                        biennium=biennium,
                        bill_number=bill_number,
                        bill_id=bill_id,
                        message="No amendments returned",
                    )
                db.upsert_amendments(conn, amendments)

                # Documents — reuse fetched XML, parse per variant
                docs = parse_documents(doc_root, biennium, bill_id) if doc_root is not None else []
                if not docs:
                    db.log_ingest_issue(
                        conn,
                        stage="documents",
                        biennium=biennium,
                        bill_number=bill_number,
                        bill_id=bill_id,
                        message="No documents returned",
                    )
                db.upsert_documents(conn, docs)

            conn.commit()

        print(f"[enrichment] governor outcomes ({sorted(seen_biennia)})...")
        gov_rows = ingest_governor_outcomes(conn, seen_biennia)
        removed_rejected = remove_rejected_heuristic_outcomes(conn, seen_biennia)
        print(f"[enrichment] legislator roster...")
        legislator_rows = ingest_legislator_roster(conn, seen_biennia)
        print(f"[enrichment] committees and members...")
        committee_rows, committee_membership_rows = ingest_committees_and_members(conn, seen_biennia)
        print(f"[enrichment] committee meetings and items...")
        meeting_rows, meeting_committee_rows, meeting_item_rows = ingest_committee_meetings_and_items(
            conn,
            biennia=seen_biennia,
            begin_date=status_begin,
            end_date=status_end,
            changed_since_date=status_begin,
        )
        print(f"[enrichment] recap categories...")
        recap_category_rows = ingest_recap_categories(
            conn,
            biennia=seen_biennia,
            begin_date=status_begin,
            end_date=status_end,
        )
        print(f"[enrichment] documents by class...")
        class_doc_rows, class_doc_dropped, class_doc_calls = ingest_documents_by_class(
            conn,
            biennia=seen_biennia,
        )
        print(f"[enrichment] reconciling missing status events...")
        status_by_billnum_rows, status_daterange_rows = reconcile_missing_status_events(
            conn,
            biennia=seen_biennia,
            begin_date=status_begin,
            end_date=status_end,
        )
        print(f"[enrichment] running data quality checks...")
        dq = run_data_quality_checks(conn, biennia=seen_biennia)
        print(
            "Phase updates: "
            f"governor={gov_rows}, rejected_heuristic_removed={removed_rejected}, "
            f"legislators={legislator_rows}, committees={committee_rows}, "
            f"committee_memberships={committee_membership_rows}, meetings={meeting_rows}, "
            f"meeting_committees={meeting_committee_rows}, meeting_items={meeting_item_rows}, "
            f"recap_categories={recap_category_rows}, docs_by_class={class_doc_rows}, "
            f"docs_by_class_dropped={class_doc_dropped}, docs_by_class_calls={class_doc_calls}, "
            f"status_by_billnum={status_by_billnum_rows}, "
            f"status_daterange={status_daterange_rows}, "
            f"dq_hard={len(dq['hard_failures'])}, dq_soft={len(dq['soft_warnings'])}"
        )

        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
        db.set_ingest_watermark(conn, "ingest_last_success_at", now_iso)
        db.set_ingest_watermark(conn, "ingest_since_date", since_date)
        db.set_ingest_watermark(conn, "status_begin", status_begin)
        db.set_ingest_watermark(conn, "status_end", status_end)
        for biennium in sorted(seen_biennia):
            db.set_ingest_watermark(conn, f"governor_outcomes:{biennium}", now_iso)
            db.set_ingest_watermark(conn, f"legislator_roster:{biennium}", now_iso)
            db.set_ingest_watermark(conn, f"committee_roster:{biennium}", now_iso)
            db.set_ingest_watermark(conn, f"committee_meetings:{biennium}", now_iso)
            db.set_ingest_watermark(conn, f"recap_categories:{biennium}", now_iso)
            db.set_ingest_watermark(conn, f"status_reconcile:{biennium}", now_iso)
            db.set_ingest_watermark(conn, f"documents_by_class:{biennium}", now_iso)

        if dq["hard_failures"]:
            raise RuntimeError("Data quality hard failures: " + " | ".join(dq["hard_failures"]))

        try:
            from helpers.build_fts_index import build_fts_index
            fts_stats = build_fts_index(conn)
            print(f"FTS index rebuilt: {fts_stats['indexed_families']} families, {fts_stats['with_full_text']} with full text")
        except Exception as exc:
            # Search degrades gracefully without the index; don't fail the run.
            print(f"WARNING: FTS index rebuild failed: {exc}")

        try:
            from api.notifications import generate_notifications
            notif_stats = generate_notifications(conn)
            print(
                f"Follow notifications created: {notif_stats['created']}"
                + (" (watermark baselined)" if notif_stats["baseline"] else "")
            )
        except Exception as exc:
            # Notifications are best-effort; don't fail the run.
            print(f"WARNING: notification generation failed: {exc}")

        db.finish_ingest_run(conn, run_id, status="success")
        conn.commit()
    except Exception as exc:
        db.finish_ingest_run(conn, run_id, status="failed", message=str(exc))
        conn.commit()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Ingest WA Legislature data")
    parser.add_argument("--db", default="wa_leg.sqlite", help="Path to SQLite database")
    parser.add_argument("--since", default="2025-01-01", help="Ingest bills introduced since this date (YYYY-MM-DD)")
    parser.add_argument("--status-begin", default="2025-01-01", help="Start of status event range (YYYY-MM-DD)")
    parser.add_argument("--status-end", default="2026-12-31", help="End of status event range (YYYY-MM-DD)")
    parser.add_argument("--start-from", default=None, help="Resume from this bill number (skips earlier bills)")
    args = parser.parse_args()

    ingest_since(
        db_path=args.db,
        since_date=args.since,
        status_begin=args.status_begin,
        status_end=args.status_end,
        start_from_bill=args.start_from,
    )
