import hashlib
import requests
from helpers.raw_store import raw_get
from lxml import etree
from datetime import datetime


BASE = "https://wslwebservices.leg.wa.gov/legislationservice.asmx"


def get_status_changes_by_bill_id_root(
    biennium: str,
    bill_id: str,
    begin_date: str,
    end_date: str,
    timeout: int = 60
) -> etree._Element:
    """
    GET /GetLegislativeStatusChangesByBillId?biennium=...&billId=...&beginDate=...&endDate=...

    Notes:
    - billId here is the *string* like "SSB 5855" / "HB 2180" (not just number)
    - begin_date/end_date are strings (service accepts many formats; safest is YYYY-MM-DD)
    """
    url = f"{BASE}/GetLegislativeStatusChangesByBillId"
    params = {
        "biennium": biennium,
        "billId": bill_id,
        "beginDate": begin_date,
        "endDate": end_date,
    }
    r = raw_get(url, params=params, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def status_changes_root_to_json(
    root: etree._Element,
    *,
    biennium: str | None = None,
    include_event_key: bool = True,
) -> list[dict]:
    """
    Parse <ArrayOfLegislativeStatus> into JSON-friendly dicts.
    If include_event_key=True, adds a stable hash for dedupe/upserts.
    """

    def first_text(node: etree._Element, xpath: str) -> str | None:
        res = node.xpath(xpath)
        if not res or res[0].text is None:
            return None
        s = res[0].text.strip()
        return s if s else None

    def to_bool(s: str | None) -> bool | None:
        if s is None:
            return None
        v = s.strip().lower()
        if v in ("true", "1", "yes"):
            return True
        if v in ("false", "0", "no"):
            return False
        return None

    def to_date(s: str | None) -> str | None:
        """
        Convert 'YYYY-MM-DDTHH:MM:SS' -> 'YYYY-MM-DD'
        Tolerate fractional seconds + trailing Z.
        """
        if not s:
            return None
        s = s.strip()
        if not s:
            return None
        if s.endswith("Z"):
            s = s[:-1]
        if "." in s:
            s = s.split(".", 1)[0]
        if len(s) == 10 and s.count("-") == 2:
            return s
        try:
            return datetime.fromisoformat(s).date().isoformat()
        except ValueError:
            return None

    events = []

    for st in root.xpath("//*[local-name()='LegislativeStatus']"):
        bill_id = first_text(st, "./*[local-name()='BillId'][1]")
        history_line = first_text(st, "./*[local-name()='HistoryLine'][1]")
        action_date = to_date(first_text(st, "./*[local-name()='ActionDate'][1]"))
        status = first_text(st, "./*[local-name()='Status'][1]")

        event = {
            "biennium": biennium,
            "bill_id": bill_id,
            "action_date": action_date,
            "status": status,
            "history_line": history_line,
            "amended_by_opposite_body": to_bool(first_text(st, "./*[local-name()='AmendedByOppositeBody'][1]")),
            "partial_veto": to_bool(first_text(st, "./*[local-name()='PartialVeto'][1]")),
            "veto": to_bool(first_text(st, "./*[local-name()='Veto'][1]")),
            "amendments_exist": to_bool(first_text(st, "./*[local-name()='AmendmentsExist'][1]")),
        }

        if include_event_key:
            # Stable-ish dedupe key: same bill + same date + same status + same line
            key_src = "|".join([
                event.get("biennium") or "",
                event.get("bill_id") or "",
                event.get("action_date") or "",
                event.get("status") or "",
                event.get("history_line") or "",
            ]).encode("utf-8")

            event["event_key"] = hashlib.sha256(key_src).hexdigest()

        events.append(event)

    # sort chronologically just to make downstream easier
    events.sort(key=lambda e: (e.get("action_date") or "", e.get("status") or "", e.get("history_line") or ""))

    return events


# ---- Example usage ----
if __name__ == "__main__":
    root = get_status_changes_by_bill_id_root(
        biennium="2025-26",
        bill_id="SSB 5855",
        begin_date="2025-01-01",
        end_date="2026-12-31",
    )

    events = status_changes_root_to_json(root, biennium="2025-26")
    print(f"Events: {len(events)}")
    if events:
        from pprint import pprint
        pprint(events[:3])