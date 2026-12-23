import io
import os
import tempfile
import unittest
from unittest.mock import patch

from docx import Document
from fastapi.testclient import TestClient
from reportlab.pdfgen.canvas import Canvas
from app.main import app

TEXT = "The Meridian engine stores cobalt energy. Indigo turbines regulate the thermal cycle."


class Study(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.path = tmp.name
        self.addCleanup(tmp.cleanup)
        env = patch.dict(os.environ, ATHENA_DATA=tmp.name)
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(app, headers={"X-Workspace": "a"*64})

    def upload(self, name, data):
        return self.client.post("/upload", files={"file": (name, data)})

    def test_pdf_and_all_modes(self):
        data = io.BytesIO()
        pdf = Canvas(data)
        pdf.drawString(72, 700, "First page introduction.")
        pdf.showPage()
        pdf.drawString(72, 700, TEXT)
        pdf.save()
        self.assertEqual(self.upload("test.pdf", data.getvalue()).status_code, 200)
        answer = self.client.post("/chat", json={"question": "What is the Meridian engine?"}).json()
        self.assertEqual(answer["sources"][0]["page"], 2)
        self.assertIn("cobalt", answer["answer"])
        for mode in ("notes", "flashcards", "quiz", "questions"):
            result = self.client.post("/generate/"+mode, json={"count": 3})
            self.assertEqual(result.status_code, 200, result.text)
            self.assertIn("test.pdf", result.text)
            if mode == "quiz":
                for q in result.json()["questions"]:
                    self.assertIn(q["answer"], range(len(q["options"])))

    def test_isolation_and_deletion(self):
        self.upload("private.md", TEXT)
        self.assertEqual(self.upload("private.md", TEXT).status_code, 409)
        other = TestClient(app, headers={"X-Workspace": "b"*64})
        self.assertFalse(other.get("/documents").json()["documents"])
        self.assertEqual(TestClient(app).get("/documents").status_code, 422)
        self.assertEqual(self.client.delete("/documents/private.md").status_code, 200)
        self.assertFalse(self.client.post("/chat", json={"question": "Meridian"}).json()["sources"])
        self.assertEqual(self.client.post("/generate/notes", json={}).status_code, 409)

    def test_docx_and_refusal(self):
        data = io.BytesIO()
        doc = Document()
        doc.add_paragraph(TEXT)
        doc.save(data)
        self.assertEqual(self.upload("book.docx", data.getvalue()).status_code, 200)
        self.assertFalse(self.client.post("/chat", json={"question": "Who invented chess?"}).json()["sources"])

    def test_invalid(self):
        for name, data in [("empty.txt", ""), ("bad.pdf", b"invalid"), ("x.exe", "text")]:
            self.assertGreaterEqual(self.upload(name, data).status_code, 400)
        self.assertEqual(self.client.post("/generate/quiz", json={"count": 99}).status_code, 422)

    def test_provider_failure(self):
        self.upload("lesson.txt", TEXT)
        with patch.dict(os.environ, {}, clear=True):
            with patch.dict(os.environ, ATHENA_DATA=str(self.path)):
                self.assertEqual(self.client.post("/generate/notes", json={"model":"gemini"}).status_code, 503)

    def test_adversarial_provider_output(self):
        self.upload("facts.txt", TEXT)
        with patch("app.study.httpx.post") as call:
            call.return_value.raise_for_status.return_value.json.return_value = {"response": "[1,0]"}
            response = self.client.post("/generate/notes", json={"model": "ollama", "count": 1})
            self.assertIn("Indigo turbines", response.json()["notes"])
            call.return_value.raise_for_status.return_value.json.return_value = {"response": "[9000]"}
            self.assertEqual(self.client.post("/generate/notes", json={"model":"ollama"}).status_code, 503)

    def test_held_out_retrieval(self):
        passages = ["Helios routes cargo through Norvell.",
                    "Tarquin stores fuel at Junction Delta.",
                    "Xenon cells power the Isara rover."]
        self.upload("reference.txt", " ".join(passages))
        for query, expected in [("Helios", 0), ("Tarquin fuel", 1), ("Isara rover", 2)]:
            answer = self.client.post("/chat", json={"question": query}).json()
            self.assertEqual(answer["sources"][0]["quote"], passages[expected])
        for query in ("Tidal forces", "Who discovered penicillin?", "Zinc density"):
            self.assertEqual(self.client.post("/chat", json={"question": query}).json()["sources"], [])
