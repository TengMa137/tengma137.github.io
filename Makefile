HUGO ?= hugo
PYTHON ?= python3
PAGEFIND ?= npx --yes pagefind@1.6.0

.PHONY: build preview
build:
	$(HUGO) --cleanDestinationDir
	$(PYTHON) scripts/check-links.py public
	$(PAGEFIND)

preview: build
	$(PYTHON) -m http.server 1313 --bind 127.0.0.1 --directory public
