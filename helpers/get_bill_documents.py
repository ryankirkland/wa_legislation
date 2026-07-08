import requests
from helpers.raw_store import raw_get
from lxml import etree
from bs4 import BeautifulSoup  # pip install beautifulsoup4

DOC_BASE = "https://wslwebservices.leg.wa.gov/legislativedocumentservice.asmx"

def get_documents_root(biennium: str, named_like: str, *, timeout: int = 60) -> etree._Element:
    """
    GET /GetDocuments?biennium=...&namedLike=...
    Expects Bill Number without prefix (2180 NOT HB 2180)
    Returns XML that includes document metadata + URLs to PDF/HTM.
    """
    url = f"{DOC_BASE}/GetDocuments"
    r = raw_get(url, params={"biennium": biennium, "namedLike": named_like}, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)

def extract_document_links(doc_root: etree._Element) -> list[dict]:
    """
    Parses the LegislativeDocumentService response into a list of dicts.
    The exact tag names can vary slightly, so we pull common candidates.
    """
    docs = doc_root.xpath("//*[local-name()='LegislativeDocument']")
    out = []

    def t(node, name):
        x = node.xpath(f"./*[local-name()='{name}'][1]")
        if not x or x[0].text is None:
            return None
        return x[0].text.strip() or None

    for d in docs:
        out.append({
            "name": t(d, "Name") or t(d, "DocumentName"),
            "class": t(d, "DocumentClass") or t(d, "Class"),
            "description": t(d, "Description"),
            "htm_url": t(d, "HtmUrl") or t(d, "HtmlUrl") or t(d, "HTMUrl"),
            "pdf_url": t(d, "PdfUrl") or t(d, "PDFUrl"),
        })
    return out

def fetch_bill_text_from_htm(htm_url: str, *, timeout: int = 60) -> str:
    """
    Fetches the HTML bill text and returns plain text.
    (You may want a more careful extractor later, but this is a great start.)
    """
    r = requests.get(htm_url, timeout=timeout)
    r.raise_for_status()

    soup = BeautifulSoup(r.text, "html.parser")

    # Remove obvious boilerplate / nav if present
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()

    text = soup.get_text("\n")
    # Clean up excessive blank lines
    lines = [ln.strip() for ln in text.splitlines()]
    lines = [ln for ln in lines if ln]
    return "\n".join(lines)

# --- Example usage ---
if __name__ == "__main__":
    biennium = "2025-26"
    bill_id = "1170"  # namedLike typically starts with this style; confirm by inspecting results

    doc_root = get_documents_root(biennium, bill_id)
    links = extract_document_links(doc_root)

    print(f"Found {len(links)} docs")
    for i, d in enumerate(links[:10], 1):
        print(i, d["name"], d["htm_url"], d["pdf_url"])

    # Pick one HTML URL to summarize:
    first_htm = next((d["htm_url"] for d in links if d["htm_url"]), None)
    if first_htm:
        bill_text = fetch_bill_text_from_htm(first_htm)
        print("\n--- bill text sample ---\n")
        print(bill_text[:2000])
