import requests
from helpers.raw_store import raw_get
from lxml import etree

BASE = "https://wslwebservices.leg.wa.gov/legislationservice.asmx"

def pretty_print_xml(root: etree._Element) -> None:
    print(etree.tostring(root, pretty_print=True, encoding="unicode"))

def get_bill_sponsors_root(bill_id: str, biennium: str, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetSponsors?biennium=string&billId=string

    since_date format:
        The WA service expects strings for bill_id like "1210" and biennium "2025-26"

    Returns:
        lxml root element parsed from response bytes.
    """
    url = f"{BASE}/GetSponsors"
    params = {
        "biennium": biennium,
        "billId": bill_id,
    }

    r = raw_get(url, params=params, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)
if __name__ == "__main__":
    root = get_bill_sponsors_root("1170", "2025-26")
    pretty_print_xml(root)
