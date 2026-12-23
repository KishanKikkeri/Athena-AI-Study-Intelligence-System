/**
 * api.js  —  Athena Frontend ↔ FastAPI Backend Service Layer
 *
 * All calls hit the Vite dev-server proxy at /api/* which forwards to
 * http://localhost:8000/* (FastAPI).
 *
 * Exact endpoint mapping (based on the Athena backend source):
 *
 *   GET  /                        → health / root
 *   POST /upload                  → multipart file upload + ingest
 *   POST /generate/notes          → { notes: string }
 *   POST /generate/flashcards     → { flashcards: [{question, answer}] }
 *   POST /generate/questions      → { questions: [{type, question, options?, answer}] }
 *   POST /generate/quiz           → { questions: [{question, options:[string], answer:int}] }
 *   POST /chat                    → { answer: string }
 *   GET  /documents               → { documents: [string] } (optional endpoint)
 */

import axios from 'axios'

// Base URL — in dev, Vite proxies /api → localhost:8000
// In production (or when running without the proxy), set VITE_API_URL env var
const BASE = import.meta.env.VITE_API_URL || '/api'

let workspace = localStorage.getItem('athena.workspace')
if (!workspace) {
  workspace = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('')
  localStorage.setItem('athena.workspace', workspace)
}
const client = axios.create({
  headers: { 'X-Workspace': workspace },
  baseURL: BASE,
  timeout: 120_000, // 2 min — LLM calls can be slow
})

// ─── Health check ──────────────────────────────────────────────────────────────
export async function checkHealth() {
  const r = await client.get('/')
  return r.data
}

// ─── Upload + Ingest a single file ────────────────────────────────────────────
// Backend: POST /upload (multipart/form-data, field name: "file")
// Returns: { message: string, chunks: number, filename: string }
export async function uploadFile(file, onProgress) {
  const form = new FormData()
  form.append('file', file)

  const r = await client.post('/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
    },
  })
  return r.data
}

// ─── Generate Notes ──────────────────────────────────────────────────────────
// Backend: POST /generate/notes
// Body:    { count?: number, model?: string }
// Returns: { notes: string }
export async function generateNotes({ count = 5, model = 'local' } = {}) {
  const r = await client.post('/generate/notes', { count, model })
  return r.data
}

// ─── Generate Flashcards ──────────────────────────────────────────────────────
// Backend: POST /generate/flashcards
// Body:    { count?: number, model?: string }
// Returns: { flashcards: Array<{ question: string, answer: string }> }
export async function generateFlashcards({ count = 10, model = 'local' } = {}) {
  const r = await client.post('/generate/flashcards', { count, model })
  return r.data
}

// ─── Generate Questions ────────────────────────────────────────────────────────
// Backend: POST /generate/questions
// Body:    { count?: number, model?: string }
// Returns: { questions: Array<{
//     type: 'mcq'|'short'|'long',
//     question: string,
//     options?: string[],   // MCQ only
//     answer: string|number // string for short/long, index for MCQ
//   }> }
export async function generateQuestions({ count = 10, model = 'local' } = {}) {
  const r = await client.post('/generate/questions', { count, model })
  return r.data
}

// ─── Generate Quiz ─────────────────────────────────────────────────────────────
// Backend: POST /generate/quiz
// Body:    { count?: number, model?: string }
// Returns: { questions: Array<{
//     question: string,
//     options: string[],
//     answer: number   // 0-based correct option index
//   }> }
export async function generateQuiz({ count = 8, model = 'local' } = {}) {
  const r = await client.post('/generate/quiz', { count, model })
  return r.data
}

// ─── Chat / Q&A ───────────────────────────────────────────────────────────────
// Backend: POST /chat
// Body:    { question: string }
// Returns: { answer: string }
export async function chat(question, model = 'local') {
  const r = await client.post('/chat', { question, model })
  return r.data
}

export async function listDocuments() {
  return (await client.get('/documents')).data
}

export async function deleteDocument(name) {
  return client.delete('/documents/' + encodeURIComponent(name))
}

export function apiError(err) {
  const detail = err?.response?.data?.detail
  return typeof detail === 'string' ? detail : detail?.[0]?.msg || err.message || 'Service unavailable'
}
