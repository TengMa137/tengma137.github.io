"""Check rendered same-site links, images, and section fragments."""

import argparse
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit


class Document(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.links = set()
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if element_id := attrs.get("id"):
            self.ids.add(element_id)
        if tag in {"a", "img"}:
            if target := attrs.get("href" if tag == "a" else "src"):
                self.links.add(target)


def check(site, base_url):
    pages = {}
    for path in site.rglob("*.html"):
        route = "/" + path.relative_to(site).as_posix()
        pages[route.removesuffix("index.html") if path.name == "index.html" else route] = Document(path)

    host = urlsplit(base_url).netloc
    errors = []
    for route, document in sorted(pages.items()):
        for link in sorted(document.links):
            url = urlsplit(urljoin(base_url.rstrip("/") + route, link))
            if url.scheme not in {"https", "http"} or url.netloc != host:
                continue
            path = unquote(url.path)
            target = pages.get(path) or pages.get(path.rstrip("/") + "/")
            if target is None and not (site / path.lstrip("/")).is_file():
                errors.append(f"{route}: missing target {link}")
            elif target is not None and url.fragment and unquote(url.fragment) not in target.ids:
                errors.append(f"{route}: missing fragment {link}")
    return pages, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("--base-url", default="https://tengma137.github.io")
    args = parser.parse_args()
    pages, errors = check(args.site, args.base_url)
    if not pages:
        parser.error(f"No HTML files in {args.site}")
    for error in errors:
        print(error)
    if errors:
        raise SystemExit(1)
    print(f"Checked links in {len(pages)} HTML pages.")
