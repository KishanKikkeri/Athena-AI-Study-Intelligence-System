# Athena · document-grounded study

Run locally with Docker from the repository root.

```sh
docker build -t athena .
docker run --rm -p 127.0.0.1:8000:8000 -v athena-data:/data athena
```

Open http://localhost:8000. Select files and choose **Ingest Documents**. Open Notes, Flashcards, Questions or Quiz, then Generate. In Chat, ask a question using terms from the source. The API reference is at /api/docs.

## What runs locally

PDF pages, DOCX paragraphs and tables, Markdown and UTF-8 text become searchable passages. SQLite FTS5 retrieves matching quotes and page references. PDF scans require external OCR. Files are limited to 10 MB each, 250 PDF pages, one million characters and 20 files per workspace. The original upload is not retained. Extracted text persists in the data volume. Remove a file in the sidebar to delete its passages.

The local mode selects excerpts, builds fill-in-the-blank exercises and scores quizzes without model keys. The output count is a maximum. Generation samples up to 300 passages across documents. Chat searches the full index and declines weak matches. Lexical matches are evidence excerpts, not guaranteed answers to every question. Check the cited original. DOCX and text citations identify files, not printed pages.

For optional model ranking set GEMINI_API_KEY, GROQ_API_KEY or OLLAMA_URL on the backend. Models can be selected with GEMINI_MODEL, GROQ_MODEL and OLLAMA_MODEL. Selecting a remote model sends up to 30 excerpts and the query to that provider. Only valid passage indices are accepted. Provider failures surface in the UI. No sample answers are substituted.

## Isolation and deployment

A random 256-bit workspace capability is kept in browser local storage and sent as X-Workspace. Anyone holding it can access that workspace. Clearing browser storage loses that link. This is a private, local application. Put authenticated access, TLS, request limits and storage quotas in front of any shared installation. Use dedicated volumes and avoid untrusted documents. Do not commit data or keys.

## Development and verification

Use Python 3.12 and Node 22. Run the API from the root and the Vite client from athena-frontend in another terminal.

```sh
pip install -r requirements.txt reportlab
python -m unittest discover -s tests -v
uvicorn app.main:app --reload
# second terminal
cd athena-frontend
npm ci
npm run dev
```

CI exercises a two-page PDF and all five views in a production container using Chrome. The original codebase agent is preserved separately in app/legacy.py with requirements-legacy.txt. Its Chroma experimental data is unused by the study service.
