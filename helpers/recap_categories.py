import requests
from helpers.raw_store import raw_get
from lxml import etree

BASE = "https://wslwebservices.leg.wa.gov/legislationservice.asmx"


def get_recap_categories_root(
    biennium: str,
    bill_number: int,
    begin_date: str,
    end_date: str,
    timeout: int = 60,
) -> etree._Element:
    """
    Calls:
        GET /GetLegislationHistoricalRecapCategoriesByLegislationNumber
    """
    url = f"{BASE}/GetLegislationHistoricalRecapCategoriesByLegislationNumber"
    r = raw_get(
        url,
        params={
            "biennium": biennium,
            "billNumber": bill_number,
            "beginDate": begin_date,
            "endDate": end_date,
        },
        timeout=timeout,
    )
    r.raise_for_status()
    return etree.fromstring(r.content)


def parse_recap_categories(root: etree._Element) -> list[dict]:
    out = []

    def _txt(node: etree._Element, name: str):
        x = node.xpath(f"./*[local-name()='{name}'][1]")
        if not x or x[0].text is None:
            return None
        s = x[0].text.strip()
        return s or None

    for n in root.xpath("//*[local-name()='LegislationRecapCategories']"):
        out.append(
            {
                "bill_number": _txt(n, "BillNumber"),
                "history_text": _txt(n, "HistoryText"),
                "action_date": _txt(n, "ActionDate"),
                "category": _txt(n, "Category"),
                "agency": _txt(n, "Agency"),
            }
        )
    return out


if __name__ == "__main__":
    sample = get_recap_categories_root("2025-26", 1022, "2025-01-01", "2026-12-31")
    rows = parse_recap_categories(sample)
    print(f"Parsed recap rows: {len(rows)}")
    print(rows[:3])
