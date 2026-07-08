import requests
from helpers.raw_store import raw_get
from lxml import etree

BASE = "https://wslwebservices.leg.wa.gov/sponsorservice.asmx"


def get_sponsor_roster_root(biennium: str, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetSponsors?biennium=YYYY-YY

    Returns:
        XML root element for ArrayOfMember.
    """
    url = f"{BASE}/GetSponsors"
    r = raw_get(url, params={"biennium": biennium}, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def parse_members(root: etree._Element, biennium: str) -> list[dict]:
    out = []

    def _txt(node: etree._Element, name: str):
        x = node.xpath(f"./*[local-name()='{name}'][1]")
        if not x or x[0].text is None:
            return None
        s = x[0].text.strip()
        return s or None

    def _int(v):
        if not v:
            return None
        try:
            return int(v)
        except Exception:
            return None

    for m in root.xpath("//*[local-name()='Member']"):
        out.append({
            "legislator_id": _int(_txt(m, "Id")),
            "biennium": biennium,
            "name": _txt(m, "Name"),
            "long_name": _txt(m, "LongName"),
            "agency": _txt(m, "Agency"),
            "acronym": _txt(m, "Acronym"),
            "party": _txt(m, "Party"),
            "district": _txt(m, "District"),
            "phone": _txt(m, "Phone"),
            "email": _txt(m, "Email"),
            "first_name": _txt(m, "FirstName"),
            "last_name": _txt(m, "LastName"),
        })

    return [x for x in out if x.get("legislator_id") is not None]


if __name__ == "__main__":
    root = get_sponsor_roster_root("2025-26")
    rows = parse_members(root, "2025-26")
    print(f"Parsed members: {len(rows)}")
    print(rows[:3])
