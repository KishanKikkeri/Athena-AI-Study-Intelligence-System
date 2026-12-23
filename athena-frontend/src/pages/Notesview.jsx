import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import toast from 'react-hot-toast'
import { generateNotes, apiError } from '../services/api'
import { Spinner, GenerateBar, NoIngest, ViewHeader, SmallBtn } from '../components/Ui'
import styles from './Notesview.module.css'

export default function NotesView({ settings, hasIngested }) {
  const [notes, setNotes] = useState(null)
  const [loading, setLoading] = useState(false)

  const generate = async () => {
    if (!hasIngested) { toast.error('Ingest documents first!'); return }
    setLoading(true)
    try {
      const data = await generateNotes({ count: settings.count, model: settings.model })
      setNotes(data.notes || data.content || data)
      toast.success('Notes generated!')
    } catch (err) {
      toast.error(apiError(err))
    } finally {
      setLoading(false)
    }
  }

  const copy = () => {
    if (!notes) return
    navigator.clipboard.writeText(typeof notes === 'string' ? notes : JSON.stringify(notes))
    toast.success('Copied to clipboard!')
  }

  const download = () => {
    if (!notes) return
    const blob = new Blob([notes], { type: 'text/markdown' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `athena-notes-${Date.now()}.md`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className={styles.view} id="notesView">
      <ViewHeader title="Structured Notes" subtitle="AI-generated study notes from your documents">
        <SmallBtn onClick={copy}   id="copyNotesBtn">📋 Copy</SmallBtn>
        <SmallBtn onClick={download} id="downloadNotesBtn">💾 Download</SmallBtn>
      </ViewHeader>

      <GenerateBar
        title="Generate Study Notes"
        description="Creates concise, structured notes with key concepts and summaries."
        btnLabel="Generate Notes"
        onGenerate={generate}
        loading={loading}
      />

      {!hasIngested && !notes && <NoIngest />}

      {loading && <Spinner label="Generating notes from your documents…" />}

      {!loading && notes && (
        <div className={styles.notesBody} id="notesContent">
          <ReactMarkdown
            components={{
              img: () => null, a: ({children}) => <span>{children}</span>,
              h1: ({children}) => <h1 className={styles.h1}>{children}</h1>,
              h2: ({children}) => <h2 className={styles.h2}>{children}</h2>,
              h3: ({children}) => <h3 className={styles.h3}>{children}</h3>,
              p:  ({children}) => <p  className={styles.p}>{children}</p>,
              ul: ({children}) => <ul className={styles.ul}>{children}</ul>,
              ol: ({children}) => <ol className={styles.ol}>{children}</ol>,
              li: ({children}) => <li className={styles.li}>{children}</li>,
              code: ({children}) => <code className={styles.code}>{children}</code>,
              blockquote: ({children}) => <blockquote className={styles.blockquote}>{children}</blockquote>,
              strong: ({children}) => <strong className={styles.strong}>{children}</strong>,
              table: ({children}) => <table className={styles.table}>{children}</table>,
              th: ({children}) => <th className={styles.th}>{children}</th>,
              td: ({children}) => <td className={styles.td}>{children}</td>,
            }}
          >
            {typeof notes === 'string' ? notes : JSON.stringify(notes, null, 2)}
          </ReactMarkdown>
        </div>
      )}
    </div>
  )
}
