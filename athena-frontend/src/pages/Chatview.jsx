import React, { useState, useRef, useEffect } from 'react'
import toast from 'react-hot-toast'
import { chat, apiError } from '../services/api'
import styles from './Chatview.module.css'

const WELCOME = {
  role: 'assistant',
  text: "Hello! I'm Athena 🦉, your AI study companion. Ingest your documents via the sidebar, then ask a question using terms from your source. I’ll show matching passages and references.",
}

export default function ChatView({ hasIngested, settings }) {
  const [messages, setMessages] = useState([WELCOME])
  const [input,    setInput]    = useState('')
  const [sending,  setSending]  = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const send = async () => {
    const q = input.trim()
    if (!q || sending) return
    if (!hasIngested) {
      return toast('Tip: ingest documents first for grounded answers', { icon: '💡' })
    }
    setInput('')
    setMessages(m => [...m, { role: 'user', text: q }, { role: 'assistant', text: '…', id: 'typing' }])
    setSending(true)

    try {
      const data = await chat(q, settings.model)
      const answer = data.answer || data.response || data
      setMessages(m => m.map(msg => msg.id === 'typing' ? { role: 'assistant', text: answer } : msg))
    } catch (err) {
      toast.error(apiError(err))
      setMessages(m => m.filter(msg => msg.id !== "typing"))
      setInput(q)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className={styles.wrap} id="chatView">
      <div className={styles.messages} id="chatMessages">
        {messages.map((m, i) => (
          <div key={i} className={`${styles.bubble} ${m.role === 'user' ? styles.user : styles.assistant}`}>
            {m.role === 'assistant' && <div className={styles.aLabel}>🦉 ATHENA</div>}
            {m.text === '…'
              ? <div className={styles.typing}><span/><span/><span/></div>
              : m.text}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className={styles.inputBar} id="chatInputBar">
        <input
          id="chatInput"
          type="text"
          className={styles.input}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && send()}
          placeholder="Ask about your documents… (e.g. 'What is photosynthesis?')"
          disabled={sending}
          aria-label="Chat message input"
        />
        <button
          className={styles.sendBtn}
          onClick={send}
          disabled={!input.trim() || sending}
          aria-label="Send message"
          id="chatSendBtn"
        >
          Send ↑
        </button>
      </div>
    </div>
  )
}
