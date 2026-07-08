import requests
from helpers.raw_store import raw_get
from lxml import etree

BASE = "https://wslwebservices.leg.wa.gov/committeeservice.asmx"


def get_active_committees_root(timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetActiveCommittees

    Returns:
        XML root element for ArrayOfCommittee.
    """
    url = f"{BASE}/GetActiveCommittees"
    r = raw_get(url, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def get_active_committee_members_root(agency: str, committee_name: str, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetActiveCommitteeMembers?agency=House|Senate&committeeName=<name>
    """
    url = f"{BASE}/GetActiveCommitteeMembers"
    r = raw_get(url, params={"agency": agency, "committeeName": committee_name}, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def parse_committees(root: etree._Element, biennium: str) -> list[dict]:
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

    for c in root.xpath("//*[local-name()='Committee']"):
        out.append(
            {
                "committee_id": _int(_txt(c, "Id")),
                "biennium": biennium,
                "name": _txt(c, "Name"),
                "long_name": _txt(c, "LongName"),
                "agency": _txt(c, "Agency"),
                "acronym": _txt(c, "Acronym"),
                "phone": _txt(c, "Phone"),
                "is_active": True,
            }
        )
    return [x for x in out if x.get("committee_id") is not None and x.get("name")]


def parse_committee_members(root: etree._Element, committee_id: int, biennium: str) -> list[dict]:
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
        out.append(
            {
                "committee_id": committee_id,
                "legislator_id": _int(_txt(m, "Id")),
                "biennium": biennium,
                "role": _txt(m, "Role"),
                "party": _txt(m, "Party"),
                "district": _txt(m, "District"),
                "is_active": True,
            }
        )
    return [x for x in out if x.get("legislator_id") is not None]


if __name__ == "__main__":
    biennium = "2025-26"
    committees_root = get_active_committees_root()
    committees = parse_committees(committees_root, biennium)
    print(f"Parsed committees: {len(committees)}")
    if committees:
        first = committees[0]
        print(f"Sample committee: {first}")
        members_root = get_active_committee_members_root(first["agency"], first["name"])
        members = parse_committee_members(members_root, first["committee_id"], biennium)
        print(f"Sample committee members: {len(members)}")
        print(members[:3])
