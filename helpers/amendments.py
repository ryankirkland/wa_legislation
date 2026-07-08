import requests
from helpers.raw_store import raw_get
from lxml import etree
from datetime import datetime


BASE = "https://wslwebservices.leg.wa.gov/legislationservice.asmx"


def pretty_print_xml(root: etree._Element) -> None:
    print(etree.tostring(root, pretty_print=True, encoding="unicode"))


def get_amendments_for_biennium_root(biennium: str, bill_number: str, timeout: int = 60) -> etree._Element:
    """
    GET /GetAmendmentsForBiennium?biennium=YYYY-YY&billNumber=NNNN
    Returns <ArrayOfAmendment ...> root element.
    """
    url = f"{BASE}/GetAmendmentsForBiennium"
    params = {"biennium": biennium, "billNumber": str(bill_number)}
    r = raw_get(url, params=params, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def amendments_root_to_json(root: etree._Element) -> list[dict]:
    """Parse WA ArrayOfAmendment XML root element into JSON-friendly dicts (defensive)."""

    def first_text(node: etree._Element, xpath: str) -> str | None:
        res = node.xpath(xpath)
        if not res or res[0].text is None:
            return None
        s = res[0].text.strip()
        return s if s else None

    def to_int(s: str | None) -> int | None:
        if not s:
            return None
        s = s.strip()
        if not s:
            return None
        try:
            return int(s)
        except ValueError:
            return None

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
        # allow date-only too
        if len(s) == 10 and s.count("-") == 2:
            return s
        try:
            return datetime.fromisoformat(s).date().isoformat()
        except ValueError:
            return None

    amendments = []

    for a in root.xpath("//*[local-name()='Amendment']"):
        amendments.append({
            "bill_number": to_int(first_text(a, "./*[local-name()='BillNumber'][1]")),
            "name": first_text(a, "./*[local-name()='Name'][1]"),
            "bill_id": first_text(a, "./*[local-name()='BillId'][1]"),
            "legislative_session": first_text(a, "./*[local-name()='LegislativeSession'][1]"),
            "type": first_text(a, "./*[local-name()='Type'][1]"),
            "floor_number": to_int(first_text(a, "./*[local-name()='FloorNumber'][1]")),
            "sponsor_name": first_text(a, "./*[local-name()='SponsorName'][1]"),
            "description": first_text(a, "./*[local-name()='Description'][1]"),
            "drafter": first_text(a, "./*[local-name()='Drafter'][1]"),
            "floor_action": first_text(a, "./*[local-name()='FloorAction'][1]"),
            "floor_action_date": to_date(first_text(a, "./*[local-name()='FloorActionDate'][1]")),
            "document_exists": to_bool(first_text(a, "./*[local-name()='DocumentExists'][1]")),
            "htm_url": first_text(a, "./*[local-name()='HtmUrl'][1]"),
            "pdf_url": first_text(a, "./*[local-name()='PdfUrl'][1]"),
            "agency": first_text(a, "./*[local-name()='Agency'][1]"),
        })

    return amendments


# ---- Example usage ----
if __name__ == "__main__":
    root = get_amendments_for_biennium_root("2025-26", "5855")
    # pretty_print_xml(root)
    data = amendments_root_to_json(root)
