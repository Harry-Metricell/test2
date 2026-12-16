"""Regression checks for guide evidence identity, including false-positive images."""

import hashlib
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from docx import Document
from docx.enum.text import WD_COLOR_INDEX
from docx.oxml.ns import qn
from PIL import Image
from guide_figures import GuideFigures

sys.dont_write_bytecode = True
MODULE = Path(__file__).with_name("verify-user-guide.py")
SPEC = importlib.util.spec_from_file_location("verify_user_guide", MODULE)
VERIFY = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(VERIFY)


class FakePage:
    def extract_text(self):
        return "New feature: Open GIS"


class FakeReader:
    pages = [FakePage()]


class GuideVerificationTests(unittest.TestCase):
    def setUp(self):
        root = MODULE.parents[1] / ".guide-staging" / "test-tmp"
        root.mkdir(parents=True, exist_ok=True)
        self.temporary = tempfile.TemporaryDirectory(dir=root)
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.evidence = self.root / "evidence"
        self.ticket = "TEST2-99"
        self.sources = []
        for index, colour in enumerate(("navy", "orange"), 1):
            source = self.evidence / self.ticket / "screenshots" / f"criterion-{index}.png"
            source.parent.mkdir(parents=True, exist_ok=True)
            Image.new("RGB", (80, 40), colour).save(source)
            self.sources.append(source)
        self.update = self.root / "update.json"
        self.update.write_text(json.dumps({"ticket": self.ticket, "title": "Open GIS", "steps": ["Open GIS."],
                                           "screenshots": [f"screenshots/{path.name}" for path in self.sources]}), encoding="utf-8")
        self.docx = self.root / "guide.docx"
        self.pdf = self.root / "guide.pdf"
        self.pdf.write_bytes(b"nonempty mocked PDF")

    def save_docx(self, screenshots):
        document = Document()
        document.add_paragraph("[[AUTO_GUIDE_CONTENT]]")
        document.add_paragraph("[[AUTO_GUIDE_UPDATE:TEST2-99]]")
        document.add_paragraph("Open GIS")
        document.add_paragraph("Open GIS.")
        for source in screenshots:
            document.add_picture(str(source))
        document.save(self.docx)

    def observed(self, sources):
        result = []
        for source in sources:
            with Image.open(source) as image:
                pixels = image.convert("RGB")
            result.append({"page": 1, "name": source.name, "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
                           "visualFingerprint": VERIFY.REPORT_VERIFIER.image_fingerprint(pixels), "image": pixels})
        return result

    def test_missing_supporting_note_is_rejected(self):
        update = json.loads(self.update.read_text())
        update['notes'] = ['Available modules depend on permissions.']
        self.update.write_text(json.dumps(update))
        self.save_docx(self.sources)
        with self.assertRaisesRegex(ValueError, 'supporting note'):
            VERIFY.verify(self.docx, self.pdf, self.update, self.evidence)

    def test_supporting_note_must_survive_pdf_conversion(self):
        update = json.loads(self.update.read_text())
        update['notes'] = ['Available modules depend on permissions.']
        self.update.write_text(json.dumps(update))
        self.save_docx(self.sources)
        document = Document(self.docx)
        document.add_paragraph(update['notes'][0]); document.save(self.docx)
        with patch.object(VERIFY, 'PdfReader', return_value=FakeReader()):
            with self.assertRaisesRegex(ValueError, 'PDF omitted an approved supporting note'):
                VERIFY.verify(self.docx, self.pdf, self.update, self.evidence)

    def check(self, observed):
        with patch.object(VERIFY, "PdfReader", return_value=FakeReader()), patch.object(VERIFY.REPORT_VERIFIER, "pdf_images", return_value=observed):
            return VERIFY.verify(self.docx, self.pdf, self.update, self.evidence)

    def test_all_expected_screenshots_pass(self):
        self.save_docx(self.sources)
        audit = self.check(self.observed(self.sources))
        self.assertEqual(len(audit["matched"]), 2)

    def test_missing_word_screenshot_fails(self):
        self.save_docx(self.sources[:1])
        with self.assertRaisesRegex(ValueError, "omitted one or more embedded screenshots"):
            self.check(self.observed(self.sources))

    def test_missing_pdf_screenshot_fails(self):
        self.save_docx(self.sources)
        with self.assertRaisesRegex(ValueError, "rendered guide PDF omitted screenshots"):
            self.check(self.observed(self.sources[:1]))

    def test_unrelated_same_sized_pdf_image_fails(self):
        self.save_docx(self.sources)
        unrelated = self.root / "unrelated.png"
        Image.new("RGB", (80, 40), "green").save(unrelated)
        with self.assertRaisesRegex(ValueError, "rendered guide PDF omitted screenshots"):
            self.check(self.observed([self.sources[0], unrelated]))

    def test_private_amendment_verifies_figure_order_links_and_highlighting(self):
        marker = "[[PRIVATE_GUIDE_UPDATE:fixture]]"
        update = {"sectionId": "gis.workspace", "steps": ["Open the map (see [[FIGURE:1]])."],
                  "screenshotCaptions": ["Map view", "Map detail"]}
        document = Document()
        document.add_paragraph("[[GUIDE_SECTION_BEGIN:gis.workspace]]")
        instruction = document.add_paragraph()
        instruction.add_run("1. " + update["steps"][0]).font.highlight_color = WD_COLOR_INDEX.YELLOW
        figures = GuideFigures(document)
        images, keys = [], []
        for number, source in enumerate(self.sources, 1):
            document.add_picture(str(source))
            caption = document.add_paragraph()
            caption.add_run(f"Figure {number}. {update['screenshotCaptions'][number - 1]}").font.highlight_color = WD_COLOR_INDEX.YELLOW
            keys.append(figures.bookmark(caption._p))
            images.append({"sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest()})
        figures.bind_local(instruction._p, keys)
        figures.refresh()
        document.add_paragraph(marker)
        document.add_paragraph("[[GUIDE_SECTION_END:gis.workspace]]")
        pages = ["Figure 1. Map view", "Figure 2. Map detail"]

        def verify():
            return VERIFY.private_figure_pages(document, marker, update, pages, images)

        self.assertEqual(verify(), [1, 2])
        with self.assertRaisesRegex(ValueError, "wrong screenshot"):
            VERIFY.private_figure_pages(document, marker, update, pages, images[::-1])

        link = next(instruction._p.iter(qn("w:hyperlink")))
        link.set(qn("w:anchor"), keys[1])
        with self.assertRaisesRegex(ValueError, "incorrect figure link"):
            verify()
        link.set(qn("w:anchor"), keys[0])

        instruction.runs[0].font.highlight_color = None
        with self.assertRaisesRegex(ValueError, "highlighted in yellow"):
            verify()


if __name__ == "__main__":
    unittest.main()
