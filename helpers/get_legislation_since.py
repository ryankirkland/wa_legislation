import requests
from helpers.raw_store import raw_get
from lxml import etree

BASE = "https://wslwebservices.leg.wa.gov/legislationservice.asmx"

def get_legislation_introduced_since_root(since_date: str, *, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetLegislationIntroducedSince?sinceDate=<since_date>

    since_date format:
        The WA service expects an ISO-like datetime string such as:
            "2026-01-01T00:00:00"
        (Often works with just "YYYY-MM-DD" too, but ISO datetime is safest.)

    Returns:
        lxml root element parsed from response bytes.
    """
    url = f"{BASE}/GetLegislationIntroducedSince"
    params = {"sinceDate": since_date}

    r = raw_get(url, params=params, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def extract_legislation_elements(root: etree._Element) -> list[etree._Element]:
    """Namespace-safe: returns all <Legislation> nodes."""
    return root.xpath("//*[local-name()='Legislation']")


if __name__ == "__main__":
    root = get_legislation_introduced_since_root("2026-01-01T00:00:00")
    nodes = extract_legislation_elements(root)
    print(f"Found {len(nodes)} legislation nodes introduced since date")
    # If you want to inspect the XML:
    # print(etree.tostring(root, pretty_print=True, encoding="unicode"))
