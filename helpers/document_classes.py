import requests
from helpers.raw_store import raw_get
from lxml import etree

BASE = "https://wslwebservices.leg.wa.gov/legislativedocumentservice.asmx"


def get_document_classes_root(biennium: str, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetDocumentClasses
    """
    url = f"{BASE}/GetDocumentClasses"
    r = raw_get(url, params={"biennium": biennium}, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def get_documents_by_class_root(biennium: str, document_class: str, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetDocumentsByClass with common class param variants.
    """
    url = f"{BASE}/GetDocumentsByClass"
    param_options = [
        {"biennium": biennium, "documentClass": document_class},
        {"biennium": biennium, "docClass": document_class},
        {"biennium": biennium, "className": document_class},
    ]
    last_exc = None
    for params in param_options:
        try:
            r = raw_get(url, params=params, timeout=timeout)
            r.raise_for_status()
            return etree.fromstring(r.content)
        except Exception as exc:
            last_exc = exc
    if last_exc:
        raise last_exc
    raise RuntimeError("Unable to fetch GetDocumentsByClass")


def get_all_documents_by_class_root(biennium: str, document_class: str, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetAllDocumentsByClass?biennium=...&documentClass=...
    """
    url = f"{BASE}/GetAllDocumentsByClass"
    r = raw_get(url, params={"biennium": biennium, "documentClass": document_class}, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def parse_document_classes(root: etree._Element) -> list[str]:
    vals = []
    nodes = root.xpath("//*[local-name()='anyType' or local-name()='string']")
    for n in nodes:
        if n.text is None:
            continue
        s = n.text.strip()
        if s:
            vals.append(s)
    out = []
    seen = set()
    for v in vals:
        if v in seen:
            continue
        seen.add(v)
        out.append(v)
    return out


if __name__ == "__main__":
    classes_root = get_document_classes_root("2025-26")
    classes = parse_document_classes(classes_root)
    print(f"Document classes: {len(classes)}")
    print(classes[:10])
