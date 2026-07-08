"""
WA Legislature SOAP XML -> Pythonic ETL-friendly parsing

What you get:
- Fetch XML once (bytes -> lxml Element)
- Extract all <Legislation> nodes (namespace-safe)
- Convert each <Legislation> subtree into a nested Python dict automatically
- Optional type coercion (bool / int / datetime)
- Optional flattening for pandas / SQL
- Simple demo runner at bottom

Test:
    python wa_leg_etl.py
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple, Union

import requests
from helpers.raw_store import raw_get
from lxml import etree

BASE = "https://wslwebservices.leg.wa.gov/legislationservice.asmx"


# ----------------------------
# Fetch / Parse
# ----------------------------

def get_legislation_root(biennium: str, bill_number: str, *, timeout: int = 30) -> etree._Element:
    """
    Calls:
        GET {BASE}/GetLegislation?biennium=YYYY-YY&billNumber=NNNN

    Returns:
        lxml root element parsed from response bytes.
    """
    url = f"{BASE}/GetLegislation"
    params = {"biennium": biennium, "billNumber": bill_number}
    r = raw_get(url, params=params, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def pretty_print_xml(root: etree._Element) -> None:
    print(etree.tostring(root, pretty_print=True, encoding="unicode"))


# ----------------------------
# XML -> nested Python objects
# ----------------------------

def local_name(tag: str) -> str:
    """Convert '{namespace}Tag' -> 'Tag'."""
    return tag.split("}", 1)[-1] if "}" in tag else tag


def element_to_obj(el: etree._Element, *, include_attributes: bool = False) -> Any:
    """
    Convert an XML element into a Python object:
    - leaf -> text or None
    - complex -> dict (lists for repeated child tags)
    Optionally includes attributes as a dict under '@attrs'.
    """
    children = list(el)
    text = (el.text or "").strip()

    # Leaf node
    if not children:
        if include_attributes and el.attrib:
            out: Dict[str, Any] = {}
            out["@attrs"] = dict(el.attrib)
            out["_text"] = text if text else None
            return out
        return text if text else None

    out_lists: Dict[str, List[Any]] = defaultdict(list)

    # Add attributes if requested
    if include_attributes and el.attrib:
        out_lists["@attrs"].append(dict(el.attrib))

    for child in children:
        key = local_name(child.tag)
        out_lists[key].append(element_to_obj(child, include_attributes=include_attributes))

    # Collapse single-item lists for readability
    collapsed: Dict[str, Any] = {}
    for k, v in out_lists.items():
        collapsed[k] = v[0] if len(v) == 1 else v

    # Keep element text if it exists alongside children (rare in this API, but safe)
    if text:
        collapsed["_text"] = text

    return collapsed


def extract_legislation_objects(root: etree._Element, *, include_attributes: bool = False) -> List[Dict[str, Any]]:
    """
    Finds all <Legislation> nodes in the response (namespace-safe)
    and converts each to a nested dict.
    """
    nodes = root.xpath("//*[local-name()='Legislation']")
    return [element_to_obj(n, include_attributes=include_attributes) for n in nodes]


# ----------------------------
# Optional: type coercion
# ----------------------------

def coerce_scalar(v: Any) -> Any:
    """
    Conservative scalar coercion:
    - "true"/"false" -> bool
    - ISO datetime strings -> datetime (naive if no TZ)
    - digits-only -> int
    Otherwise returns original string.
    """
    if not isinstance(v, str):
        return v

    s = v.strip()
    if not s:
        return None

    sl = s.lower()
    if sl == "true":
        return True
    if sl == "false":
        return False

    # ISO datetime like "2026-01-12T00:00:00"
    if "T" in s:
        try:
            return datetime.fromisoformat(s)
        except ValueError:
            pass

    # int (digits-only)
    if s.isdigit():
        try:
            return int(s)
        except ValueError:
            pass

    return s


def coerce_types(obj: Any) -> Any:
    """Recursively apply coerce_scalar to all leaves in dict/list structures."""
    if isinstance(obj, dict):
        return {k: coerce_types(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [coerce_types(v) for v in obj]
    return coerce_scalar(obj)


# ----------------------------
# Optional: flatten for pandas / SQL
# ----------------------------

def flatten(obj: Any, parent_key: str = "", sep: str = "__") -> List[Tuple[str, Any]]:
    """
    Flatten nested dicts to (key, value) pairs using path keys.
    Lists are preserved as lists by default (stored as JSON-like objects in a column).
    """
    items: List[Tuple[str, Any]] = []

    if isinstance(obj, dict):
        for k, v in obj.items():
            new_key = f"{parent_key}{sep}{k}" if parent_key else k
            items.extend(flatten(v, new_key, sep=sep))
    elif isinstance(obj, list):
        # keep list as-is; alternatively, index elements if you prefer
        items.append((parent_key, obj))
    else:
        items.append((parent_key, obj))

    return items


def flatten_record(record: Dict[str, Any], *, sep: str = "__") -> Dict[str, Any]:
    return dict(flatten(record, sep=sep))


# ----------------------------
# Demo runner
# ----------------------------


if __name__ == "__main__":
    biennium = "2025-26"
    bill_number = "5181" # 2180 (Bill) 8206 (Joint Resolution) 4012 (Joint Memorial - HJM) 1500 (Engrossed Substitute Bill ESHB)

    root = get_legislation_root(biennium, bill_number)

    print(root)

    print("\n--- Raw XML (pretty) ---")
    pretty_print_xml(root)

    print("\n--- Extracted Legislation dict(s) ---")
    records = extract_legislation_objects(root)
    print(records[0])

    print("\n--- Coerced types ---")
    records_typed = [coerce_types(r) for r in records]
    print(records_typed[0])

    print("\n--- Flattened (for DataFrame/SQL) ---")
    flat = [flatten_record(r) for r in records_typed]
    print(list(flat[0].keys())[:25], "...")

    import pandas as pd
    df2 = pd.DataFrame(flat)
    print(df2.head())
