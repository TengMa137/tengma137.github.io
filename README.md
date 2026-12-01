# Matt’s engineering notes

The site uses Hugo Extended 0.148.2, Markdown, and Pagefind. Clone with `git clone --recurse-submodules`, or initialize the theme with `git submodule update --init`.

- `hugo server` provides a live preview while editing Markdown.
- `make preview` builds the searchable site and serves it at http://localhost:1313/. It uses Node.js to run the pinned Pagefind CLI and Python 3 to serve the files. Stop and rerun it after edits to refresh the search index.
- `make build` writes the publishable site and search index to `public/`.

Add published notes in `content/posts/`. A note with `notebook: agents-rag` gets the notebook navigation. The reading order is set in `content/notebooks/agents-rag.md`. A project or notebook page that links to a note appears under **Linked from** on that note.

Use regular Markdown links in Obsidian or any text editor. From a project note, for example, use `[evaluation results](../posts/2026-4-26-AgentSystem3.md#The%20recorded%20comparisons)`. Keep private notes outside this public repository.
