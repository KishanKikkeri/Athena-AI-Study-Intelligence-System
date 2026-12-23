from contextlib import contextmanager
import hashlib
import os
from pathlib import Path
import sqlite3
from typing import Annotated, Literal

from fastapi import FastAPI, UploadFile, Header, HTTPException
from pydantic import BaseModel, Field
from .study import citation, extract, materials, rank, words

app = FastAPI(title="Athena Study API")
Workspace = Annotated[str, Header(alias="X-Workspace", pattern=r"^[a-f0-9]{64}$")]


@contextmanager
def database(key):
    directory = Path(os.getenv("ATHENA_DATA", ".athena"))
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    path = directory / (hashlib.sha256(key.encode()).hexdigest() + ".sqlite3")
    conn = sqlite3.connect(path, timeout=10)
    try:
        with conn:
            conn.execute("PRAGMA secure_delete=ON")
            conn.execute("CREATE TABLE IF NOT EXISTS docs (name TEXT PRIMARY KEY, size INTEGER)")
            conn.execute("CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5(name UNINDEXED, page UNINDEXED, body)")
            yield conn
    finally:
        conn.close()


@app.get("/")
def health():
    return {"status": "ok"}


@app.get("/documents")
def documents(workspace: Workspace):
    with database(workspace) as db:
        rows = db.execute("SELECT name,size FROM docs ORDER BY rowid").fetchall()
    return {"documents": [dict(name=n, size=s, ingested=True) for n, s in rows]}


@app.post("/upload")
def upload(file: UploadFile, workspace: Workspace):
    name = (file.filename or "").strip()
    if not name or len(name) > 180 or any(c in name for c in "/\\\r\n\0") or name in (".", ".."):
        raise HTTPException(422, "Use a short filename without path separators.")
    data = file.file.read(10_000_001)
    if len(data) > 10_000_000:
        raise HTTPException(413, "Maximum upload size is 10 MB.")
    rows = extract(name, data)
    with database(workspace) as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT 1 FROM docs WHERE name=?", (name,)).fetchone():
            raise HTTPException(409, "Document already exists. Remove it before replacing.")
        if db.execute("SELECT COUNT(*) FROM docs").fetchone()[0] >= 20:
            raise HTTPException(409, "Remove a document before adding another.")
        db.execute("INSERT INTO docs VALUES (?,?)", (name, len(data)))
        db.executemany("INSERT INTO passages VALUES (?,?,?)", ((name, p, t) for p, t in rows))
    return dict(filename=name, chunks=len(rows), message="Indexed")


@app.delete("/documents/{name}")
def remove(name: str, workspace: Workspace):
    with database(workspace) as db:
        db.execute("DELETE FROM docs WHERE name=?", (name,))
        db.execute("DELETE FROM passages WHERE name=?", (name,))
        db.execute("INSERT INTO passages(passages) VALUES('optimize')")
    return {"deleted": name}


class Settings(BaseModel):
    model: Literal["local", "gemini", "groq", "ollama"] = "local"
    count: int = Field(default=5, ge=1, le=20)


class Question(Settings):
    question: str = Field(min_length=1, max_length=1000, pattern=r"\S")


@app.post("/generate/{kind}")
def generate(kind: Literal["notes", "flashcards", "questions", "quiz"], body: Settings, workspace: Workspace):
    with database(workspace) as db:
        rows = db.execute("""SELECT name,page,body FROM (
            SELECT name,page,body,row_number() OVER (PARTITION BY name ORDER BY rowid) AS seq, count(*) OVER (PARTITION BY name) AS total
            FROM passages) ORDER BY (seq-1) % max(1, total/12), seq, name LIMIT 300""").fetchall()
    if not rows:
        raise HTTPException(409, "Ingest documents first.")
    return materials(rank(rows, body.model, kind), kind, body.count)


@app.post("/chat")
def chat(body: Question, workspace: Workspace):
    terms = list(dict.fromkeys(words(body.question)))[:24]
    rows = []
    if terms:
        match = " OR ".join(f'"{word}"' for word in terms)
        with database(workspace) as db:
            rows = db.execute("SELECT name,page,body FROM passages WHERE passages MATCH ? ORDER BY rank LIMIT 30",
                              (match,)).fetchall()
        rows = [r for r in rows if len(set(terms).intersection(words(r[2]))) >= max(1, (len(terms)*2+2)//3)]
    if not rows:
        return dict(answer="I couldn't find supporting text in your documents.", sources=[])
    rows = rank(rows, body.model, body.question)[:3]
    return dict(answer="\n\n".join(f"{r[2]} [{citation(r)}]" for r in rows),
                sources=[dict(filename=n, page=p, quote=t) for n, p, t in rows])
