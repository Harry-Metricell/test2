from collections import Counter
from pathlib import Path
import argparse
import hashlib
import os
import shutil
import subprocess
import tempfile
from uuid import uuid4
from zipfile import ZipFile
import json
import re
from pypdf import PdfReader

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, Twips


def make_link(paragraph, title, anchor, level):
    run = paragraph.add_run(title)
    run.bold = level == 1
    run.font.size = Pt(10)
    link = OxmlElement("w:hyperlink")
    link.set(qn("w:anchor"), anchor)
    link.append(run._r)
    paragraph._p.append(link)


def add_page_reference(paragraph, anchor, page):
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), f" PAGEREF {anchor} \\h ")
    run = paragraph.add_run(str(page))
    run.font.size = Pt(10)
    field.append(run._r)
    paragraph._p.append(field)


def export(source, target, cached_pages):
    doc = Document(source)
    body = doc._element.body
    contents = next(p for p in doc.paragraphs if p.text == "Contents")
    old_rows = []
    for node in list(body)[list(body).index(contents._p) + 1:]:
        if not node.xpath("./w:fldSimple[starts-with(normalize-space(@w:instr), 'PAGEREF ')]"):
            break
        old_rows.append(node)
    assert old_rows
    legacy_anchors = {
        node.xpath("./w:fldSimple")[0].get(qn("w:instr")).split()[1]
        for node in old_rows
    }

    headings = []
    seen_bookmarks = Counter(b.get(qn("w:name")) for b in body.iter(qn("w:bookmarkStart")))
    for paragraph in doc.paragraphs:
        title = paragraph.text.strip()
        number = re.match(r"^(\d+(?:\.\d+)*)\s+", title)
        if not paragraph.style.name.lower().startswith(("guide heading", "heading")):
            continue
        anchors = [b.get(qn("w:name")) for b in paragraph._p.iter(qn("w:bookmarkStart"))]
        if not number and not any(anchor in legacy_anchors for anchor in anchors):
            continue
        assert len(anchors) == 1 and seen_bookmarks[anchors[0]] == 1, title
        level = number[1].count(".") + 1 if number else int(paragraph.style.name[-1])
        headings.append({"title": title, "anchor": anchors[0], "level": level})
    assert len(headings) > len(old_rows)
    assert legacy_anchors.issubset({h["anchor"] for h in headings})
    assert not cached_pages or set(cached_pages) == {h["anchor"] for h in headings}

    table = doc.add_table(rows=0, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    section = doc.sections[0]
    width = (section.page_width - section.left_margin - section.right_margin) // 635
    widths = (width - 560, 560)
    for col, twips in zip(table.columns, widths):
        col.width = Twips(twips)
    for entry in headings:
        row = table.add_row()
        row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
        level = entry["level"]
        for cell, twips in zip(row.cells, widths):
            cell.width = Twips(twips)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
            fmt = cell.paragraphs[0].paragraph_format
            fmt.space_before = Pt(3 if level == 1 else 0)
            fmt.space_after = Pt(0)
            fmt.line_spacing = 1.08
            fmt.keep_with_next = level == 1
        label, page = (cell.paragraphs[0] for cell in row.cells)
        label.paragraph_format.left_indent = Pt(min(level - 1, 3) * 11)
        make_link(label, entry["title"], entry["anchor"], level)
        page.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        add_page_reference(page, entry["anchor"], cached_pages.get(entry["anchor"], 1))
    contents._p.addnext(table._tbl)
    for old in old_rows:
        body.remove(old)

    markers = re.compile(r"\[\[(?:PRIVATE_GUIDE_UPDATE:[a-f0-9]{64}|GUIDE_SECTION_(?:BEGIN|END):[a-z0-9.-]+)\]\]")
    removed = 0
    for paragraph in list(doc.paragraphs):
        if markers.fullmatch(paragraph.text.strip()):
            body.remove(paragraph._p)
            removed += 1
    assert removed > 0 and not markers.search("".join(body.itertext()))
    for link in body.iter(qn("w:hyperlink")):
        anchor = link.get(qn("w:anchor"))
        if anchor and anchor in {h["anchor"] for h in headings}:
            assert seen_bookmarks[anchor] == 1

    target.parent.mkdir(parents=True, exist_ok=True)
    doc.save(target)
    return headings


def normalized(text):
    return " ".join(text.split())


def cache_rendered_pages(pdf, entries):
    reader = PdfReader(pdf)
    pages = {page.indirect_reference.idnum: page for page in reader.pages}
    page_text = {ref: page.extract_text() for ref, page in pages.items()}
    labels = {ref: int(match[1]) for ref, text in page_text.items()
              if (match := re.search(r"Commercial in Confidence\s*Page\s*(\d+)", text))}
    contents_started = False
    links, lines = [], []
    for ref, page in pages.items():
        if not contents_started:
            contents_started = "Contents" in page_text[ref].splitlines()
        if not contents_started:
            continue
        # Page references have their own right-hand column. Identify the
        # annotations in that column and verify every displayed target.
        right_column = float(page.mediabox.width) * 0.84
        annotations = [annotation.get_object() for annotation in page.get("/Annots", [])]
        links.extend(sorted(
            (a for a in annotations if a.get("/Dest") and a["/Rect"][0] > right_column),
            key=lambda a: -float(a["/Rect"][3]),
        ))
        lines.extend(normalized(line) for line in page_text[ref].splitlines())
        if len(links) >= len(entries):
            break
    if len(links) != len(entries):
        raise ValueError(f"Expected {len(entries)} contents links, found {len(links)}")
    result = {}
    for entry, link in zip(entries, links):
        ref = link["/Dest"][0].idnum
        number = labels.get(ref)
        title = normalized(entry["title"])
        if not number or f"{title} {number}" not in lines or title not in normalized(page_text[ref]):
            raise ValueError(f"Incorrect or wrapped contents page reference for {title}")
        result[entry["anchor"]] = number
    return result


def render(guide, renderer, folder):
    profile = (folder / "lo-profile").resolve().as_uri()
    process = subprocess.run([str(renderer), f"-env:UserInstallation={profile}", "--headless",
                              "--norestore", "--convert-to", "pdf", "--outdir", str(folder), str(guide)],
                             capture_output=True, text=True, errors="replace", timeout=240)
    pdf = folder / guide.with_suffix(".pdf").name
    if process.returncode or not pdf.is_file():
        raise ValueError(f"Guide renderer did not produce a PDF: {process.stderr or process.stdout}")
    return pdf


def sha256(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def build(source, target, renderer):
    target.parent.mkdir(parents=True, exist_ok=True)
    # Inherit the configured directory's permissions on Windows.
    folder = target.parent / f"guide-sharing-{uuid4().hex}"
    folder.mkdir()
    try:
        draft = folder / "draft.docx"
        entries = export(source, draft, {})
        pages = cache_rendered_pages(render(draft, renderer, folder), entries)
        verified = folder / "verified.docx"
        export(source, verified, pages)
        if cache_rendered_pages(render(verified, renderer, folder), entries) != pages:
            raise ValueError("Contents pagination changed after caching page references")
        with ZipFile(verified) as package:
            for name in package.namelist():
                if name.startswith("word/") and name.endswith(".xml"):
                    contents = package.read(name)
                    if b"PRIVATE_GUIDE_UPDATE:" in contents or b"GUIDE_SECTION_" in contents:
                        raise ValueError("An internal guide marker survived the sharing export")
        os.replace(verified, target)
    finally:
        if folder.resolve().parent == target.parent.resolve():
            shutil.rmtree(folder)
    return len(entries)


def atomic_json(path, obj):
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent,
                                     delete=False) as handle:
        json.dump(obj, handle)
        temporary = Path(handle.name)
    try:
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", type=Path,
                        default=Path(os.environ.get("LOCALAPPDATA") or ".") / "TEST2/private-guide")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("prepare")
    confirm = sub.add_parser("confirm")
    for name in ("item-id", "source-sha256", "previous-tag", "content-tag"):
        confirm.add_argument("--" + name, required=True)
    args = parser.parse_args()
    directory = args.directory.resolve()
    state_path = directory / "sharepoint-target.json"
    if not state_path.is_file():
        print(json.dumps({"status": "not_configured"}))
        return
    state = read(state_path)
    if not all(state.get(key) for key in ("driveId", "itemId", "folderId", "contentTag", "sourceSha256")):
        raise ValueError("The private SharePoint target is incomplete")
    pending_path = directory / "sharepoint-pending.json"
    candidate_path = directory / "sharepoint-candidate.json"
    if not pending_path.is_file():
        print(json.dumps({"status": "unchanged"}))
        return
    pending = read(pending_path)
    source = directory / "Metricell Platform User Guide.docx"
    checksum = pending["sourceSha256"]
    candidate = directory / "sharepoint-export" / "Metricell Platform User Guide.docx"
    record = read(candidate_path) if candidate_path.is_file() else {}
    if args.command == "confirm":
        if (args.item_id != state["itemId"] or args.previous_tag != state["contentTag"]
                or args.content_tag == args.previous_tag
                or record.get("sourceSha256") != args.source_sha256
                or not candidate.is_file() or record.get("exportSha256") != sha256(candidate)):
            raise ValueError("SharePoint confirmation does not match the prepared export")
        state.update(sourceSha256=args.source_sha256, contentTag=args.content_tag)
        atomic_json(state_path, state)
        print(json.dumps({"status": "published", "itemId": state["itemId"]}))
        return
    if checksum == state["sourceSha256"]:
        print(json.dumps({"status": "unchanged"}))
        return
    if sha256(source) != checksum:
        raise ValueError("Private guide differs from the last verified publication")
    if (record.get("sourceSha256") != checksum or not candidate.is_file()
            or record.get("exportSha256") != sha256(candidate)):
        renderer = Path(os.environ.get("TEST2_SOFFICE") or directory.parent / "libreoffice/program/soffice.exe")
        console = renderer.with_suffix(".com")
        count = build(source, candidate, console if console.is_file() else renderer)
        if sha256(source) != checksum:
            raise ValueError("Private guide changed during SharePoint export")
        record = {"sourceSha256": checksum, "exportSha256": sha256(candidate), "entries": count}
        atomic_json(candidate_path, record)
    print(json.dumps({"status": "ready", **pending, "path": str(candidate), "entries": record["entries"],
                      "target": {key: state[key] for key in ("driveId", "itemId", "folderId", "contentTag")}}))


if __name__ == "__main__":
    main()
