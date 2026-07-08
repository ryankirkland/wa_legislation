import requests
from helpers.raw_store import raw_get
from lxml import etree

BASE = "https://wslwebservices.leg.wa.gov/committeemeetingservice.asmx"


def get_committee_meetings_root(begin_date: str, end_date: str, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetCommitteeMeetings?beginDate=YYYY-MM-DD&endDate=YYYY-MM-DD
    """
    url = f"{BASE}/GetCommitteeMeetings"
    r = raw_get(url, params={"beginDate": begin_date, "endDate": end_date}, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def get_revised_committee_meetings_root(changed_since_date: str, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetRevisedCommitteeMeetings?changedSinceDate=YYYY-MM-DD
    """
    url = f"{BASE}/GetRevisedCommitteeMeetings"
    r = raw_get(url, params={"changedSinceDate": changed_since_date}, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


def get_committee_meeting_items_root(agenda_id: int, timeout: int = 60) -> etree._Element:
    """
    Calls:
        GET /GetCommitteeMeetingItems?agendaId=<AgendaId>
    """
    url = f"{BASE}/GetCommitteeMeetingItems"
    r = raw_get(url, params={"agendaId": agenda_id}, timeout=timeout)
    r.raise_for_status()
    return etree.fromstring(r.content)


if __name__ == "__main__":
    meetings = get_committee_meetings_root("2026-01-01", "2026-01-07")
    agenda_ids = [
        int(x.text.strip())
        for x in meetings.xpath("//*[local-name()='CommitteeMeeting']/*[local-name()='AgendaId'][1]")
        if x.text and x.text.strip().isdigit()
    ]
    print(f"Meeting agendas parsed: {len(agenda_ids)}")
    if agenda_ids:
        items = get_committee_meeting_items_root(agenda_ids[0])
        count = len(items.xpath("//*[local-name()='CommitteeMeetingItem']"))
        print(f"Items for first agenda ({agenda_ids[0]}): {count}")
