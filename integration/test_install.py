"""Exercise static-site integration in a disposable directory."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

import install

NAV = '<nav aria-label="Main navigation"><a href="/work/">saviorSEC</a></nav>'
INDEX = '<div class="work-index"><span>01 / SPECTRA</span></div>'
GRID = ('<section class="work-grid"><article class="research-card">'
        '<section>Example</section></article></section>')


class IntegrationTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.work = self.root / install.WORK
        self.home = self.root / "index.html"
        self.art = self.root / install.ART
        self.work.parent.mkdir()
        self.home.write_bytes(("Café\r\n" + NAV).encode())
        self.work.write_text(NAV + INDEX + GRID, encoding="utf-8")

    def test_plan_preserves_originals_and_repeats_cleanly(self):
        before = self.home.read_bytes()
        changes = install.plan(self.root)
        self.assertEqual(set(changes), {self.home, self.work, self.art})
        self.assertEqual(self.home.read_bytes(), before)
        self.assertFalse(self.art.exists())
        install.apply(changes)
        self.assertEqual(self.home.read_bytes().replace(install.TAB.encode(), b""), before)
        html = self.work.read_text(encoding="utf-8")
        self.assertIn(install.TAB, html)
        self.assertIn("public data center records", html)
        self.assertIn("download the source data", html)
        self.assertIn('02 / COOKED</span></div>', html)
        self.assertIn('href="https://cooked.churchofmalware.org/#data" target="_blank"', html)
        self.assertIn('href="https://git.churchofmalware.org/ek0mssavi0r/cooked"', html)
        self.assertIn('src="/work/art/cooked.svg"', html)
        self.assertEqual(ElementTree.parse(self.art).getroot().get("viewBox"), "0 0 800 440")
        self.assertEqual(install.plan(self.root), {})

    def test_ignores_decoys_and_unrelated_pages(self):
        html = f'<!-- {NAV} --><script>{NAV}</script><nav>Other navigation</nav>'
        self.assertEqual(install.update(html, False), html)

    def test_incomplete_project_entry_aborts_without_writing(self):
        for content in [NAV + INDEX, NAV + GRID, NAV + INDEX.replace("SPECTRA", "COOKED") + GRID]:
            with self.subTest(content=content):
                self.work.write_text(content)
                with self.assertRaises(ValueError):
                    install.plan(self.root)
                self.assertNotIn(b"COOKED", self.home.read_bytes())
                self.assertFalse(self.art.exists())

    def test_refuses_conflicting_art(self):
        self.art.parent.mkdir()
        self.art.write_text("existing")
        with self.assertRaises(ValueError):
            install.plan(self.root)
        self.assertEqual(self.art.read_text(), "existing")

    def test_refuses_symlinked_art_directory(self):
        self.art.parent.symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(ValueError):
            install.plan(self.root)
        self.assertFalse((self.root / "cooked.svg").exists())
