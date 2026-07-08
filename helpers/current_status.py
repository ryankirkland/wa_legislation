import requests
from helpers.raw_store import raw_get
from lxml import etree
from datetime import datetime

BASE = "https://wslwebservices.leg.wa.gov/legislationservice.asmx"

def get_current_status_root(biennium: str, bill_number: str, timeout: int = 30) -> etree._Element:
    """
    GET /GetCurrentStatus?biennium=YYYY-YY&billNumber=NNNN
    Returns <LegislativeStatus ...> root element.
    """
    url = f"{BASE}/GetCurrentStatus"
    params = {"biennium": biennium, "billNumber": str(bill_number)}
    r = raw_get(url, params=params, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)

def current_status_to_dict(root: etree._Element) -> dict:
    """
    Convert <LegislativeStatus> XML -> JSON-friendly dict with light type coercion.
    """

    def first_text(xpath: str) -> str | None:
        res = root.xpath(xpath)
        if not res or res[0].text is None:
            return None
        s = res[0].text.strip()
        return s if s else None

    def to_bool(s: str | None) -> bool | None:
        if s is None:
            return None
        s = s.strip().lower()
        if s in ("true", "1", "yes"):
            return True
        if s in ("false", "0", "no"):
            return False
        return None

    def to_date(s: str | None) -> str | None:
        if not s:
            return None
        s = s.strip()
        # tolerate trailing Z or fractional seconds if they ever appear
        if s.endswith("Z"):
            s = s[:-1]
        if "." in s:
            s = s.split(".", 1)[0]
        try:
            return datetime.fromisoformat(s).date().isoformat()
        except ValueError:
            return None

    data = {
        "bill_id": first_text("./*[local-name()='BillId'][1]"),
        "history_line": first_text("./*[local-name()='HistoryLine'][1]"),
        "action_date": to_date(first_text("./*[local-name()='ActionDate'][1]")),
        "status": first_text("./*[local-name()='Status'][1]"),
        "amended_by_opposite_body": to_bool(first_text("./*[local-name()='AmendedByOppositeBody'][1]")),
        "partial_veto": to_bool(first_text("./*[local-name()='PartialVeto'][1]")),
        "veto": to_bool(first_text("./*[local-name()='Veto'][1]")),
        "amendments_exist": to_bool(first_text("./*[local-name()='AmendmentsExist'][1]")),
    }

    return data

# Example usage
if __name__ == "__main__":
    root = get_current_status_root("2025-26", "5855")
    status = current_status_to_dict(root)
    print(status)
