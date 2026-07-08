from __future__ import annotations

import argparse
import difflib
import re
import sqlite3
import textwrap
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests
from bs4 import BeautifulSoup


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def _normalize_text(text: str) -> str:
    lines = [" ".join(line.split()) for line in text.splitlines()]
    out = "\n".join([line for line in lines if line])
    return out.strip()


def fetch_html_text(url: str, timeout: int = 25) -> str | None:
    if not url:
        return None
    resp = requests.get(url, timeout=timeout)
    resp.raise_for_status()
    # Pass raw bytes so BeautifulSoup sniffs the real encoding (BOM / <meta charset>).
    # resp.text defaults to ISO-8859-1 when the server omits a charset header,
    # which mangled UTF-8 bill text into mojibake (e.g. "Â" for NBSP).
    soup = BeautifulSoup(resp.content, 'html.parser')

    for tag in soup(['script', 'style', 'noscript']):
        tag.decompose()

    text = soup.get_text('\n', strip=True)
    text = text.replace('﻿', '').replace('\xa0', ' ')
    text = _normalize_text(text)
    return text or None


def _upsert_text_version(
    conn,
    *,
    biennium: str,
    bill_id: str,
    source_type: str,
    source_key: str,
    source_label: str | None,
    source_url: str | None,
    extracted_text: str | None,
) -> None:
    conn.execute(
        """
        INSERT INTO bill_text_versions (
          biennium, bill_id, source_type, source_key, source_label, source_url, extracted_text, extracted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (biennium, bill_id, source_type, source_key) DO UPDATE SET
          source_label = excluded.source_label,
          source_url = excluded.source_url,
          extracted_text = excluded.extracted_text,
          extracted_at = excluded.extracted_at
        """,
        (
            biennium,
            bill_id,
            source_type,
            source_key,
            source_label,
            source_url,
            extracted_text,
            now_iso(),
        ),
    )


def _cache_source_text(
    conn,
    *,
    biennium: str,
    bill_id: str,
    source_type: str,
    source_key: str,
    source_label: str | None,
    source_url: str | None,
) -> None:
    row = conn.execute(
        """
        SELECT text_version_id, extracted_text
        FROM bill_text_versions
        WHERE biennium = ? AND bill_id = ? AND source_type = ? AND source_key = ?
        """,
        (biennium, bill_id, source_type, source_key),
    ).fetchone()
    if row and row["extracted_text"] and row["extracted_text"].strip():
        return

    extracted_text = None
    if source_url and source_url.lower().startswith('http') and source_url.lower().endswith('.htm'):
        try:
            extracted_text = fetch_html_text(source_url)
        except Exception:
            extracted_text = None

    _upsert_text_version(
        conn,
        biennium=biennium,
        bill_id=bill_id,
        source_type=source_type,
        source_key=source_key,
        source_label=source_label,
        source_url=source_url,
        extracted_text=extracted_text,
    )


def _bill_doc_token(label: str | None) -> str | None:
    if not label:
        return None
    token = str(label).strip().split()[0]
    return token or None


def _bill_doc_sort_key(version: dict[str, Any]) -> tuple[int, int, str]:
    label = str(version.get('source_label') or '')
    normalized = label.strip().upper()
    hyphen_count = normalized.count('-')
    alpha_weight = len(''.join(ch for ch in normalized if not ch.isdigit()))
    return (hyphen_count, alpha_weight, normalized)


def _sort_text_versions(text_versions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    def source_rank(v: dict[str, Any]) -> tuple[int, str]:
        source_type = str(v.get('source_type') or '')
        if source_type == 'document':
            return (0, str(v.get('source_label') or ''))
        if source_type == 'amendment':
            return (1, str(v.get('source_label') or ''))
        return (2, str(v.get('source_label') or ''))

    return sorted(
        text_versions,
        key=lambda v: (
            str(v.get('bill_id') or ''),
            source_rank(v)[0],
            source_rank(v)[1],
            str(v.get('source_key') or ''),
        ),
    )


def _unique_versions_by_content(versions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: set[tuple[str, str, str]] = set()
    out: list[dict[str, Any]] = []
    for v in versions:
        key = (
            str(v.get('source_label') or ''),
            str(v.get('source_url') or ''),
            str(v.get('extracted_text') or ''),
        )
        if key in seen:
            continue
        seen.add(key)
        out.append(v)
    return out


def _trim_diff(diff_text: str, max_chars: int = 120_000) -> str:
    if len(diff_text) <= max_chars:
        return diff_text
    return diff_text[:max_chars] + '\n... [diff truncated]'


def _diff_unified(*, from_lines: list[str], to_lines: list[str], fromfile: str, tofile: str) -> str:
    return '\n'.join(
        difflib.unified_diff(
            from_lines,
            to_lines,
            fromfile=fromfile,
            tofile=tofile,
            lineterm='',
        )
    )


def _flat_ws(text: str) -> str:
    return ' '.join(str(text or '').split())


def _line_wrap_for_diff(text: str, width: int = 110) -> list[str]:
    flat = _flat_ws(text)
    if not flat:
        return ['']
    return textwrap.wrap(
        flat,
        width=width,
        break_long_words=False,
        break_on_hyphens=False,
        replace_whitespace=False,
        drop_whitespace=False,
    ) or [flat]


def _find_substring(haystack: str, needle: str, *, start: int = 0) -> int:
    if not needle:
        return -1
    idx = haystack.find(needle, start)
    if idx >= 0:
        return idx
    # Case-insensitive fallback for minor casing mismatches in extracted text.
    return haystack.lower().find(needle.lower(), start)


def _extract_instruction_blocks(amendment_text: str) -> list[str]:
    if not amendment_text:
        return []
    head = amendment_text.split('EFFECT:', 1)[0]
    head = head.split('--- END ---', 1)[0]
    blocks = []
    for part in re.split(r'(?=On page\s+\d+)', head, flags=re.IGNORECASE):
        part = part.strip()
        if part.lower().startswith('on page '):
            blocks.append(part)
    return blocks


def _strip_outer_quotes(text: str) -> str:
    s = text.strip()
    if len(s) >= 2 and s[0] == '"' and s[-1] == '"':
        return s[1:-1]
    return s


def _parse_instruction_block(block: str) -> dict[str, Any] | None:
    flat = _flat_ws(block)
    if not flat:
        return None

    # after "<anchor>" strike "<old>" and insert "<new>"
    m = re.search(
        r'after\s+"(?P<after>.*?)"\s+strike\s+"(?P<strike>.*?)"\s+and insert\s+(?P<insert>.+)$',
        flat,
        flags=re.IGNORECASE,
    )
    if m:
        return {
            'type': 'after_strike_insert',
            'after': m.group('after'),
            'strike': m.group('strike'),
            'insert': _strip_outer_quotes(m.group('insert')),
            'summary': flat,
        }

    # after "<anchor>" strike all material through "<end>" ... and insert "<new...>"
    m = re.search(
        r'after\s+"(?P<after>.*?)"\s+strike all material through\s+"(?P<through>.*?)"(?:.*?\s+and insert\s+(?P<insert>.+))?$',
        flat,
        flags=re.IGNORECASE,
    )
    if m:
        insert_raw = m.group('insert')
        return {
            'type': 'after_through',
            'after': m.group('after'),
            'through': m.group('through'),
            'insert': _strip_outer_quotes(insert_raw) if insert_raw else '',
            'summary': flat,
        }

    # strike "<old>" and insert "<new>"
    m = re.search(
        r'strike\s+"(?P<strike>.*?)"\s+and insert\s+(?P<insert>.+)$',
        flat,
        flags=re.IGNORECASE,
    )
    if m:
        return {
            'type': 'strike_insert',
            'strike': m.group('strike'),
            'insert': _strip_outer_quotes(m.group('insert')),
            'summary': flat,
        }

    # after "<anchor>" insert "<new>"
    m = re.search(
        r'after\s+"(?P<after>.*?)"\s+insert\s+(?P<insert>.+)$',
        flat,
        flags=re.IGNORECASE,
    )
    if m:
        return {
            'type': 'after_insert',
            'after': m.group('after'),
            'insert': _strip_outer_quotes(m.group('insert')),
            'summary': flat,
        }

    return {
        'type': 'unparsed',
        'summary': flat,
    }


def _context_slice(text: str, start: int, end: int, *, pad: int = 260) -> tuple[str, int, int]:
    left = max(0, start - pad)
    right = min(len(text), end + pad)
    return text[left:right], left, right


def _targeted_diff_from_op(
    *,
    bill_text: str,
    amend_label: str,
    bill_label: str,
    op: dict[str, Any],
    op_index: int,
) -> str | None:
    flat_bill = _flat_ws(bill_text)
    if not flat_bill:
        return None

    op_type = op.get('type')
    before_snip = ''
    after_snip = ''

    if op_type == 'after_strike_insert':
        after_anchor = _flat_ws(op.get('after') or '')
        strike_text = _flat_ws(op.get('strike') or '')
        insert_text = _flat_ws(op.get('insert') or '')
        if not after_anchor or not strike_text:
            return None
        anchor_idx = _find_substring(flat_bill, after_anchor)
        if anchor_idx < 0:
            return None
        search_start = anchor_idx + len(after_anchor)
        strike_idx = _find_substring(flat_bill, strike_text, start=search_start)
        if strike_idx < 0:
            return None
        strike_end = strike_idx + len(strike_text)
        before_snip, left, right = _context_slice(flat_bill, strike_idx, strike_end)
        replaced = flat_bill[:strike_idx] + insert_text + flat_bill[strike_end:]
        after_snip = replaced[left:left + len(before_snip) + max(0, len(insert_text) - len(strike_text)) + 32]
    elif op_type == 'strike_insert':
        strike_text = _flat_ws(op.get('strike') or '')
        insert_text = _flat_ws(op.get('insert') or '')
        if not strike_text:
            return None
        strike_idx = _find_substring(flat_bill, strike_text)
        if strike_idx < 0:
            return None
        strike_end = strike_idx + len(strike_text)
        before_snip, left, right = _context_slice(flat_bill, strike_idx, strike_end)
        replaced = flat_bill[:strike_idx] + insert_text + flat_bill[strike_end:]
        after_snip = replaced[left:left + len(before_snip) + max(0, len(insert_text) - len(strike_text)) + 32]
    elif op_type == 'after_insert':
        after_anchor = _flat_ws(op.get('after') or '')
        insert_text = _flat_ws(op.get('insert') or '')
        if not after_anchor or not insert_text:
            return None
        anchor_idx = _find_substring(flat_bill, after_anchor)
        if anchor_idx < 0:
            return None
        insert_at = anchor_idx + len(after_anchor)
        before_snip, left, right = _context_slice(flat_bill, insert_at, insert_at)
        replaced = flat_bill[:insert_at] + ' ' + insert_text + flat_bill[insert_at:]
        after_snip = replaced[left:left + len(before_snip) + len(insert_text) + 64]
    elif op_type == 'after_through':
        after_anchor = _flat_ws(op.get('after') or '')
        through_anchor = _flat_ws(op.get('through') or '')
        insert_text = _flat_ws(op.get('insert') or '')
        if not after_anchor or not through_anchor:
            return None
        anchor_idx = _find_substring(flat_bill, after_anchor)
        if anchor_idx < 0:
            return None
        delete_start = anchor_idx + len(after_anchor)
        through_idx = _find_substring(flat_bill, through_anchor, start=delete_start)
        if through_idx < 0:
            return None
        delete_end = through_idx + len(through_anchor)
        before_snip, left, right = _context_slice(flat_bill, delete_start, delete_end)
        replacement = (' ' + insert_text) if insert_text else ''
        replaced = flat_bill[:delete_start] + replacement + flat_bill[delete_end:]
        after_snip = replaced[left:left + len(before_snip) + len(replacement) + 64]
    else:
        return None

    before_lines = _line_wrap_for_diff(before_snip)
    after_lines = _line_wrap_for_diff(after_snip)
    return _trim_diff(
        _diff_unified(
            from_lines=before_lines,
            to_lines=after_lines,
            fromfile=f"Bill:{bill_label} [targeted #{op_index}]",
            tofile=f"Amendment:{amend_label} [targeted #{op_index}]",
        )
    )


def _targeted_amendment_diff(
    *,
    bill_text: str,
    bill_label: str,
    amend_text: str,
    amend_label: str,
) -> tuple[str | None, list[dict[str, Any]]]:
    blocks = _extract_instruction_blocks(amend_text)
    ops = [_parse_instruction_block(block) for block in blocks]
    ops = [op for op in ops if op]
    targeted_chunks: list[str] = []
    applied_ops: list[dict[str, Any]] = []
    for idx, op in enumerate(ops, start=1):
        diff_text = _targeted_diff_from_op(
            bill_text=bill_text,
            amend_label=amend_label,
            bill_label=bill_label,
            op=op,
            op_index=idx,
        )
        if not diff_text:
            continue
        targeted_chunks.append(diff_text)
        applied_ops.append(op)

    if not targeted_chunks:
        return None, ops
    return '\n'.join(targeted_chunks), ops


def _matching_bill_doc_for_amendment(
    amendment_version: dict[str, Any],
    bill_doc_versions: list[dict[str, Any]],
) -> dict[str, Any] | None:
    if not bill_doc_versions:
        return None
    amend_label = str(amendment_version.get('source_label') or '')
    target_token = _bill_doc_token(amend_label)
    if target_token:
        for doc in bill_doc_versions:
            if _bill_doc_token(doc.get('source_label')) == target_token:
                return doc
    # Fall back to the latest/most-derived bill doc for the same bill_id, otherwise the last doc overall.
    amend_bill_id = str(amendment_version.get('bill_id') or '')
    same_bill_docs = [d for d in bill_doc_versions if str(d.get('bill_id') or '') == amend_bill_id]
    if same_bill_docs:
        return same_bill_docs[-1]
    return bill_doc_versions[-1]


def _generate_and_store_diffs(
    conn,
    *,
    biennium: str,
    text_versions: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    versions_with_text = [tv for tv in text_versions if tv.get('extracted_text')]
    bill_doc_versions = _unique_versions_by_content(
        [tv for tv in versions_with_text if tv.get('source_type') == 'document']
    )
    bill_doc_versions.sort(key=_bill_doc_sort_key)
    amendment_versions = _unique_versions_by_content(
        [tv for tv in versions_with_text if tv.get('source_type') == 'amendment']
    )

    version_diffs: list[dict[str, Any]] = []
    for i, prev in enumerate(bill_doc_versions):
        for curr in bill_doc_versions[i + 1:]:
            diff_text = _trim_diff(
                _diff_unified(
                    from_lines=str(prev.get('extracted_text') or '').splitlines(),
                    to_lines=str(curr.get('extracted_text') or '').splitlines(),
                    fromfile=f"Bill:{prev.get('source_label') or prev.get('source_key')}",
                    tofile=f"Bill:{curr.get('source_label') or curr.get('source_key')}",
                )
            )
            _upsert_diff(
                conn,
                biennium=biennium,
                bill_id=str(curr.get('bill_id') or ''),
                from_source_key=str(prev.get('source_key') or ''),
                to_source_key=str(curr.get('source_key') or ''),
                diff_text=diff_text,
            )
            version_diffs.append(
                {
                    'bill_id': curr.get('bill_id'),
                    'from_source_key': prev.get('source_key'),
                    'from_label': prev.get('source_label'),
                    'to_source_key': curr.get('source_key'),
                    'to_label': curr.get('source_label'),
                    'diff_text': diff_text,
                }
            )

    amendment_diffs: list[dict[str, Any]] = []
    for amend in amendment_versions:
        target_doc = _matching_bill_doc_for_amendment(amend, bill_doc_versions)
        if not target_doc:
            continue
        targeted_diff_text, parsed_ops = _targeted_amendment_diff(
            bill_text=str(target_doc.get('extracted_text') or ''),
            bill_label=str(target_doc.get('source_label') or target_doc.get('source_key') or ''),
            amend_text=str(amend.get('extracted_text') or ''),
            amend_label=str(amend.get('source_label') or amend.get('source_key') or ''),
        )
        diff_mode = 'targeted' if targeted_diff_text else 'full_document'
        diff_text = targeted_diff_text or _trim_diff(
            _diff_unified(
                from_lines=str(target_doc.get('extracted_text') or '').splitlines(),
                to_lines=str(amend.get('extracted_text') or '').splitlines(),
                fromfile=f"Bill:{target_doc.get('source_label') or target_doc.get('source_key')}",
                tofile=f"Amendment:{amend.get('source_label') or amend.get('source_key')}",
            )
        )
        _upsert_diff(
            conn,
            biennium=biennium,
            bill_id=str(amend.get('bill_id') or ''),
            from_source_key=str(target_doc.get('source_key') or ''),
            to_source_key=str(amend.get('source_key') or ''),
            diff_text=diff_text,
        )
        amendment_diffs.append(
            {
                'bill_id': amend.get('bill_id'),
                'amendment_source_key': amend.get('source_key'),
                'amendment_label': amend.get('source_label'),
                'base_source_key': target_doc.get('source_key'),
                'base_source_label': target_doc.get('source_label'),
                'diff_mode': diff_mode,
                'parsed_operation_count': len(parsed_ops),
                'diff_text': diff_text,
            }
        )

    return version_diffs, amendment_diffs


def ensure_bill_text_assets(conn, *, biennium: str, bill_number: int) -> None:
    bill_rows = conn.execute(
        """
        SELECT bill_id
        FROM bills
        WHERE biennium = ? AND bill_number = ?
        ORDER BY LENGTH(bill_id), bill_id
        """,
        (biennium, bill_number),
    ).fetchall()
    bill_ids = [r['bill_id'] for r in bill_rows]
    if not bill_ids:
        return

    placeholders = ','.join('?' for _ in bill_ids)
    doc_rows = conn.execute(
        f"""
        SELECT doc_key, bill_id, document_class, name, htm_url, pdf_url
        FROM documents
        WHERE biennium = ?
          AND bill_id IN ({placeholders})
          AND COALESCE(document_class, '') IN ('Bills', 'Bill')
        ORDER BY bill_id, name
        """,
        (biennium, *bill_ids),
    ).fetchall()
    for d in doc_rows:
        url = d['htm_url'] or d['pdf_url']
        _cache_source_text(
            conn,
            biennium=biennium,
            bill_id=d['bill_id'],
            source_type='document',
            source_key=d['doc_key'],
            source_label=d['name'] or d['document_class'],
            source_url=url,
        )

    amendment_urls_seen: set[str] = set()

    amend_rows = conn.execute(
        f"""
        SELECT amendment_key, bill_id, name, htm_url, pdf_url
        FROM amendments
        WHERE biennium = ?
          AND bill_id IN ({placeholders})
        ORDER BY bill_id, COALESCE(floor_action_date, ''), COALESCE(floor_number, 0), name
        """,
        (biennium, *bill_ids),
    ).fetchall()
    for a in amend_rows:
        url = a['htm_url'] or a['pdf_url']
        if url:
            amendment_urls_seen.add(str(url).strip().lower())
        _cache_source_text(
            conn,
            biennium=biennium,
            bill_id=a['bill_id'],
            source_type='amendment',
            source_key=a['amendment_key'],
            source_label=a['name'],
            source_url=url,
        )

    # Some bills (e.g., HB 2320) have many amendment HTML docs in `documents` but sparse rows in `amendments`.
    amend_doc_rows = conn.execute(
        f"""
        SELECT doc_key, bill_id, name, htm_url, pdf_url
        FROM documents
        WHERE biennium = ?
          AND bill_id IN ({placeholders})
          AND COALESCE(document_class, '') = 'Amendments'
        ORDER BY bill_id, name
        """,
        (biennium, *bill_ids),
    ).fetchall()
    for d in amend_doc_rows:
        url = d['htm_url'] or d['pdf_url']
        normalized_url = str(url).strip().lower() if url else ''
        if normalized_url and normalized_url in amendment_urls_seen:
            continue
        _cache_source_text(
            conn,
            biennium=biennium,
            bill_id=d['bill_id'],
            source_type='amendment',
            source_key=f"doc:{d['doc_key']}",
            source_label=d['name'],
            source_url=url,
        )


def _upsert_diff(
    conn,
    *,
    biennium: str,
    bill_id: str,
    from_source_key: str,
    to_source_key: str,
    diff_text: str,
) -> None:
    conn.execute(
        """
        INSERT INTO bill_text_diffs (
          biennium, bill_id, from_source_key, to_source_key, diff_text, generated_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (biennium, bill_id, from_source_key, to_source_key) DO UPDATE SET
          diff_text = excluded.diff_text,
          generated_at = excluded.generated_at
        """,
        (biennium, bill_id, from_source_key, to_source_key, diff_text, now_iso()),
    )


def build_bill_text_payload(conn, *, biennium: str, bill_number: int) -> dict[str, Any]:
    ensure_bill_text_assets(conn, biennium=biennium, bill_number=bill_number)

    variant_rows = conn.execute(
        """
        SELECT bill_id
        FROM bills
        WHERE biennium = ? AND bill_number = ?
        ORDER BY LENGTH(bill_id), bill_id
        """,
        (biennium, bill_number),
    ).fetchall()
    bill_ids = [r['bill_id'] for r in variant_rows]
    if not bill_ids:
        return {
            'full_bill_text': None,
            'source_text_links': [],
            'amendment_diffs': [],
            'version_diffs': [],
            'text_versions': [],
        }

    placeholders = ','.join('?' for _ in bill_ids)
    text_versions = _sort_text_versions([
        dict(r)
        for r in conn.execute(
            f"""
            SELECT source_type, source_key, source_label, source_url, extracted_text, extracted_at, bill_id
            FROM bill_text_versions
            WHERE biennium = ? AND bill_id IN ({placeholders})
            ORDER BY bill_id,
                     CASE source_type WHEN 'document' THEN 0 ELSE 1 END,
                     source_label
            """,
            (biennium, *bill_ids),
        ).fetchall()
    ])

    source_links_raw = [
        dict(r)
        for r in conn.execute(
            f"""
            SELECT 'document' AS source_type, doc_key AS source_key, bill_id, document_class AS source_class,
                   name AS source_label, htm_url, pdf_url
            FROM documents
            WHERE biennium = ? AND bill_id IN ({placeholders})
            UNION ALL
            SELECT 'amendment' AS source_type, amendment_key AS source_key, bill_id, 'Amendment' AS source_class,
                   name AS source_label, htm_url, pdf_url
            FROM amendments
            WHERE biennium = ? AND bill_id IN ({placeholders})
            ORDER BY bill_id, source_type, source_label
            """,
            (biennium, *bill_ids, biennium, *bill_ids),
        ).fetchall()
    ]

    grouped_links: dict[tuple[str, str, str, str, str], dict[str, Any]] = {}
    for row in source_links_raw:
        key = (
            row.get('source_type') or '',
            row.get('source_class') or '',
            row.get('source_label') or '',
            row.get('htm_url') or '',
            row.get('pdf_url') or '',
        )
        existing = grouped_links.get(key)
        if not existing:
            grouped_links[key] = {
                **row,
                'bill_id': row.get('bill_id') or '',
                '_bill_ids': {row.get('bill_id')} if row.get('bill_id') else set(),
            }
            continue
        if row.get('bill_id'):
            existing['_bill_ids'].add(row['bill_id'])

    source_links = []
    for item in grouped_links.values():
        bill_ids = sorted(item.pop('_bill_ids'))
        item['bill_id'] = ', '.join(bill_ids)
        source_links.append(item)
    source_links.sort(
        key=lambda r: (
            r.get('source_type') or '',
            r.get('source_class') or '',
            r.get('source_label') or '',
            r.get('bill_id') or '',
        )
    )

    base_docs = [
        tv for tv in text_versions
        if tv['source_type'] == 'document' and tv.get('extracted_text')
    ]
    base_text = base_docs[0]['extracted_text'] if base_docs else None
    version_diffs, amendment_diffs = _generate_and_store_diffs(
        conn,
        biennium=biennium,
        text_versions=text_versions,
    )

    return {
        'full_bill_text': base_text,
        'source_text_links': source_links,
        'amendment_diffs': amendment_diffs,
        'version_diffs': version_diffs,
        'text_versions': text_versions,
    }


def _open_conn(db_path: str | None):
    resolved = Path(db_path).resolve() if db_path else (Path(__file__).resolve().parents[1] / 'wa_leg.sqlite')
    conn = sqlite3.connect(str(resolved))
    conn.row_factory = sqlite3.Row
    return conn, resolved


def _ensure_text_tables_in_conn(conn) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS bill_text_versions (
          text_version_id INTEGER PRIMARY KEY AUTOINCREMENT,
          biennium TEXT NOT NULL,
          bill_id TEXT NOT NULL,
          source_type TEXT NOT NULL,
          source_key TEXT NOT NULL,
          source_label TEXT,
          source_url TEXT,
          extracted_text TEXT,
          extracted_at TEXT NOT NULL,
          UNIQUE (biennium, bill_id, source_type, source_key)
        );

        CREATE INDEX IF NOT EXISTS idx_bill_text_versions_lookup
          ON bill_text_versions(biennium, bill_id, source_type);

        CREATE TABLE IF NOT EXISTS bill_text_diffs (
          diff_id INTEGER PRIMARY KEY AUTOINCREMENT,
          biennium TEXT NOT NULL,
          bill_id TEXT NOT NULL,
          from_source_key TEXT NOT NULL,
          to_source_key TEXT NOT NULL,
          diff_text TEXT,
          generated_at TEXT NOT NULL,
          UNIQUE (biennium, bill_id, from_source_key, to_source_key)
        );
        """
    )


def _list_bill_families(
    conn,
    *,
    biennium: str | None = None,
    changed_only: bool = False,
    versioned_only: bool = False,
    limit: int | None = None,
) -> list[tuple[str, int]]:
    params: list[Any] = []
    where_biennium = ""
    if biennium:
        where_biennium = "WHERE b.biennium = ?"
        params.append(biennium)

    if changed_only:
        sql = f"""
        WITH source_rows AS (
          SELECT d.biennium, d.bill_id, COALESCE(d.ingested_at, '') AS src_ingested_at
          FROM documents d
          WHERE COALESCE(d.document_class, '') IN ('Bills', 'Bill', 'Amendments')
          UNION ALL
          SELECT a.biennium, a.bill_id, COALESCE(a.ingested_at, '') AS src_ingested_at
          FROM amendments a
        ),
        source_families AS (
          SELECT b.biennium, b.bill_number, MAX(sr.src_ingested_at) AS max_source_ingested_at
          FROM bills b
          JOIN source_rows sr
            ON sr.biennium = b.biennium
           AND sr.bill_id = b.bill_id
          {where_biennium}
          GROUP BY b.biennium, b.bill_number
        ),
        asset_families AS (
          SELECT
            b.biennium,
            b.bill_number,
            MAX(COALESCE(v.extracted_at, '')) AS max_extracted_at,
            MAX(COALESCE(d.generated_at, '')) AS max_generated_at
          FROM bills b
          LEFT JOIN bill_text_versions v
            ON v.biennium = b.biennium
           AND v.bill_id = b.bill_id
          LEFT JOIN bill_text_diffs d
            ON d.biennium = b.biennium
           AND d.bill_id = b.bill_id
          {where_biennium}
          GROUP BY b.biennium, b.bill_number
        )
        SELECT sf.biennium, sf.bill_number
        FROM source_families sf
        LEFT JOIN asset_families af
          ON af.biennium = sf.biennium
         AND af.bill_number = sf.bill_number
        WHERE sf.max_source_ingested_at > MAX(COALESCE(af.max_extracted_at, ''), COALESCE(af.max_generated_at, ''))
           OR MAX(COALESCE(af.max_extracted_at, ''), COALESCE(af.max_generated_at, '')) = ''
        ORDER BY sf.biennium DESC, sf.bill_number
        """
        rows = conn.execute(sql, params * 2 if biennium else params).fetchall()
    else:
        sql = f"""
        SELECT DISTINCT b.biennium, b.bill_number
        FROM bills b
        {where_biennium}
        ORDER BY b.biennium DESC, b.bill_number
        """
        rows = conn.execute(sql, params).fetchall()

    families = [(str(r["biennium"]), int(r["bill_number"])) for r in rows if r["biennium"] and r["bill_number"] is not None]

    if versioned_only and families:
        params2: list[Any] = []
        where_biennium_docs = ""
        if biennium:
            where_biennium_docs = "WHERE d.biennium = ?"
            params2.append(biennium)
        versioned_rows = conn.execute(
            f"""
            SELECT b.biennium, b.bill_number
            FROM bills b
            JOIN documents d
              ON d.biennium = b.biennium
             AND d.bill_id = b.bill_id
            {where_biennium_docs}
              {"AND" if where_biennium_docs else "WHERE"} COALESCE(d.document_class, '') IN ('Bills', 'Bill')
            GROUP BY b.biennium, b.bill_number
            HAVING COUNT(DISTINCT COALESCE(d.name, '')) >= 2
            """,
            params2,
        ).fetchall()
        versioned_set = {
            (str(r["biennium"]), int(r["bill_number"]))
            for r in versioned_rows
            if r["biennium"] and r["bill_number"] is not None
        }
        families = [f for f in families if f in versioned_set]

    if limit is not None and limit >= 0:
        return families[:limit]
    return families


def _process_bill_family(conn, *, biennium: str, bill_number: int, resolved: Path) -> tuple[int, int, int]:
    payload = build_bill_text_payload(conn, biennium=biennium, bill_number=bill_number)
    conn.commit()
    text_versions = payload.get('text_versions') or []
    version_diffs = payload.get('version_diffs') or []
    amendment_diffs = payload.get('amendment_diffs') or []
    print(
        f"[{biennium} #{bill_number}] stored in {resolved.name}: "
        f"{len(text_versions)} text versions, {len(version_diffs)} bill version diffs, {len(amendment_diffs)} amendment diffs"
    )
    return len(text_versions), len(version_diffs), len(amendment_diffs)


def _main() -> int:
    parser = argparse.ArgumentParser(description='Precompute bill text versions and diffs into SQLite.')
    parser.add_argument('--biennium', help='Biennium, e.g. 2025-26')
    parser.add_argument('--bill-number', type=int, help='Bill number, e.g. 2320')
    parser.add_argument(
        '--changed-only',
        action='store_true',
        help='Process all changed bill families (based on docs/amendments ingested_at vs text asset timestamps).',
    )
    parser.add_argument(
        '--all-bills',
        action='store_true',
        help='Process all bill families (optionally scoped with --biennium).',
    )
    parser.add_argument(
        '--versioned-only',
        action='store_true',
        help='Batch mode only: process only bill families with multiple distinct bill text document versions.',
    )
    parser.add_argument('--limit', type=int, help='Max number of bill families to process in batch mode')
    parser.add_argument('--db', help='Path to SQLite DB (defaults to repo wa_leg.sqlite)')
    args = parser.parse_args()

    batch_mode = bool(args.changed_only or args.all_bills)
    if args.bill_number is not None:
        if not args.biennium:
            parser.error('--bill-number requires --biennium')
        if batch_mode:
            parser.error('--bill-number cannot be combined with --changed-only/--all-bills')
    else:
        if not batch_mode:
            parser.error('Provide --biennium and --bill-number, or use --changed-only / --all-bills')
    if args.versioned_only and not batch_mode:
        parser.error('--versioned-only requires --changed-only or --all-bills')

    conn, resolved = _open_conn(args.db)
    try:
        _ensure_text_tables_in_conn(conn)
        if args.bill_number is not None and args.biennium:
            _process_bill_family(conn, biennium=args.biennium, bill_number=args.bill_number, resolved=resolved)
            return 0

        families = _list_bill_families(
            conn,
            biennium=args.biennium,
            changed_only=bool(args.changed_only),
            versioned_only=bool(args.versioned_only),
            limit=args.limit,
        )
        if args.changed_only and args.versioned_only:
            mode_label = 'changed versioned bill families'
        elif args.changed_only:
            mode_label = 'changed bill families'
        elif args.versioned_only:
            mode_label = 'versioned bill families'
        else:
            mode_label = 'bill families'
        scope = f" for {args.biennium}" if args.biennium else ''
        print(f"Processing {len(families)} {mode_label}{scope} in {resolved}...")
        processed = 0
        failed = 0
        total_text_versions = 0
        total_version_diffs = 0
        total_amendment_diffs = 0
        for biennium, bill_number in families:
            try:
                tv, vd, ad = _process_bill_family(conn, biennium=biennium, bill_number=bill_number, resolved=resolved)
                processed += 1
                total_text_versions += tv
                total_version_diffs += vd
                total_amendment_diffs += ad
            except Exception as exc:
                conn.rollback()
                failed += 1
                print(f"[{biennium} #{bill_number}] FAILED: {exc}")
        print(
            "Batch complete: "
            f"processed={processed}, failed={failed}, "
            f"text_versions={total_text_versions}, version_diffs={total_version_diffs}, amendment_diffs={total_amendment_diffs}"
        )
        return 0
    finally:
        conn.close()


if __name__ == '__main__':
    raise SystemExit(_main())
