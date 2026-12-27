"""Add COOKED to a local static Church of Malware site. Dry run by default."""

import argparse
import os
import shutil
from html.parser import HTMLParser
from pathlib import Path
from tempfile import NamedTemporaryFile

HERE = Path(__file__).resolve().parent
WORK = Path("work/index.html")
ART = Path("work/art/cooked.svg")
URL = "https://cooked.churchofmalware.org/"
TAB = (f'<a href="{URL}" target="_blank" rel="noopener noreferrer" '
       'aria-label="COOKED (opens in a new tab)">COOKED</a>')


class Blocks(HTMLParser):
    """Locate insertion points without reserializing the site's HTML."""

    def __init__(self, html):
        super().__init__()
        self.starts = [0]
        for line in html.split("\n"):
            self.starts.append(self.starts[-1] + len(line) + 1)
        self.active = {}
        self.blocks = {}
        self.cards = 0
        self.feed(html)
        self.close()
        if self.active:
            raise ValueError("Unclosed navigation or project markup")

    def position(self):
        line, col = self.getpos()
        return self.starts[line - 1] + col

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = (attrs.get("class") or "").split()
        if tag == "article" and "research-card" in classes and "grid" in self.active:
            self.cards += 1
        if tag == "a" and "nav" in self.active and attrs.get("href") == "/work/":
            name = "link"
        elif tag == "nav" and attrs.get("aria-label") == "Main navigation":
            name = "nav"
        elif tag == "div" and "work-index" in classes:
            name = "index"
        elif tag == "section" and "work-grid" in classes:
            name = "grid"
        else:
            for key, (kind, start, depth) in list(self.active.items()):
                if kind == tag:
                    self.active[key] = kind, start, depth + 1
            return
        if name in self.active or name in self.blocks:
            raise ValueError(f"Ambiguous {name} markup")
        self.active[name] = (tag, self.position(), 1)

    def handle_endtag(self, tag):
        for key, (kind, start, depth) in list(self.active.items()):
            if tag != kind:
                continue
            if depth > 1:
                self.active[key] = kind, start, depth - 1
            else:
                self.blocks[key] = (start, self.position())
                del self.active[key]


def update(html, is_work):
    parser = Blocks(html)
    blocks = parser.blocks
    insert = {}
    if "nav" in blocks and "link" in blocks:
        start, end = blocks["nav"]
        if URL.rstrip("/") not in html[start:end]:
            insert[html.index(">", blocks["link"][1]) + 1] = TAB
    elif is_work:
        raise ValueError("Expected a Main navigation link to /work/")

    if is_work:
        if not {"grid", "index"} <= blocks.keys() or not parser.cards:
            raise ValueError("Expected a work-index and a populated work-grid")
        grid, end_grid = blocks["grid"]
        idx, end_idx = blocks["index"]
        has_card = URL.rstrip("/") in html[grid:end_grid]
        has_index = "COOKED" in html[idx:end_idx]
        if has_card != has_index:
            raise ValueError("Incomplete COOKED entry. Review work/index.html first.")
        if not has_card:
            number = f"{parser.cards + 1:02d}"
            insert[end_idx] = f"<span>{number} / COOKED</span>"
            insert[end_grid] = (HERE / "card.html").read_text("utf-8").format(number=number)

    for offset in sorted(insert, reverse=True):
        html = html[:offset] + insert[offset] + html[offset:]
    return html


def plan(root):
    """Validate every destination before writing any file."""
    if not (root / WORK).is_file():
        raise ValueError(f"Missing {root / WORK}")
    changes = {}
    for item in [WORK, ART]:
        if (root / item).resolve() != root / item:
            raise ValueError(f"Refusing a symlink in {item}")
    for page in sorted(root.rglob("*.html")):
        path = page.relative_to(root)
        if any(p.startswith(".") or p in ("vendor", "node_modules") for p in path.parts):
            continue
        if page.is_symlink() or not page.is_file():
            continue
        content = page.read_bytes()
        if path != WORK and b"Main navigation" not in content:
            continue
        try:
            replacement = update(content.decode("utf-8"), path == WORK).encode("utf-8")
        except ValueError as exc:
            raise ValueError(f"{page} – {exc}") from exc
        if replacement != content:
            changes[page] = replacement
    art = (HERE / "cooked.svg").read_bytes()
    if not (root / ART).exists():
        changes[root / ART] = art
    elif (root / ART).read_bytes() != art:
        raise ValueError(f"An unrelated artwork already exists at {root / ART}")
    return changes


def apply(changes):
    for path, content in changes.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = NamedTemporaryFile(dir=path.parent, delete=False)
        try:
            with tmp:
                tmp.write(content)
            if path.exists():
                shutil.copymode(path, tmp.name)
            else:
                os.chmod(tmp.name, 0o644)
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("site", type=Path, help="Static site root containing work/index.html")
    cli.add_argument("--apply", action="store_true", help="Write the proposed changes")
    options = cli.parse_args()
    try:
        root = options.site.resolve()
        changes = plan(root)
        for path in changes:
            print(path.relative_to(root))
        if options.apply:
            apply(changes)
        print(f"{len(changes)} file(s) " + ("updated" if options.apply else "would change"))
    except (OSError, ValueError) as error:
        cli.error(str(error))
