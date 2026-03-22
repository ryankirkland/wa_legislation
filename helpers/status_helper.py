import re

def parse_status(raw: str) -> dict:
    """
    Convert WA status shorthand into structured, user-friendly metadata.
    Returns:
        {
          raw,
          short,
          chamber,
          description
        }
    """

    if not raw:
        return {
            "raw": None,
            "short": "Unknown",
            "chamber": None,
            "description": "Status unavailable"
        }

    s = raw.strip()
    low = s.lower()

    chamber = None
    if low.startswith("h "):
        chamber = "House"
    elif low.startswith("s "):
        chamber = "Senate"

    patterns = [
        ("1st rdg", "First Reading", "Bill introduced and assigned to committee"),
        ("2nd rdg", "Second Reading", "Eligible for floor debate and amendments"),
        ("3rd rdg", "Third Reading", "Final floor debate and vote"),
        ("rules", "Rules Committee", "Waiting for leadership scheduling"),
        ("committee", "In Committee", "Under committee review"),
        ("passed legislature", "Passed Legislature", "Passed both chambers"),
        ("passed house", "Passed House", "Passed the House chamber"),
        ("passed senate", "Passed Senate", "Passed the Senate chamber"),
        ("signed", "Signed into Law", "Signed by the Governor"),
        ("veto", "Vetoed", "Vetoed by the Governor"),
        ("engrossed", "Engrossed", "Bill text updated after amendments"),
        ("plcd 2nd rdg", "Placed on Second Reading", "Moved from committee to floor calendar"),
    ]

    for key, label, desc in patterns:
        if key in low:
            return {
                "raw": s,
                "short": label,
                "chamber": chamber,
                "description": desc
            }

    return {
        "raw": s,
        "short": s.title(),
        "chamber": chamber,
        "description": s
    }
