import React, { useState } from 'react'
import toast from 'react-hot-toast'
import { generateFlashcards, apiError } from '../services/api'
import { Spinner, GenerateBar, NoIngest, ViewHeader, SmallBtn } from '../components/Ui'
import styles from './Flashcardsview.module.css'

function FlashCard({ q, a }) {
  const [flipped, setFlipped] = useState(false)
  return (
    <div
      className={`${styles.card} ${flipped ? styles.flipped : ''}`}
      onClick={() => setFlipped(f => !f)}
      role="button"
      tabIndex={0}
      aria-label={flipped ? 'Answer: click to flip back' : 'Question: click to reveal answer'}
      onKeyDown={e => e.key === 'Enter' && setFlipped(f => !f)}
    >
      <div className={styles.cardInner}>
        <div className={styles.cardFront}>
          <div className={styles.cardTag}>QUESTION</div>
          <div className={styles.cardText}>{q}</div>
          <div className={styles.cardHint}>Click to reveal ↓</div>
        </div>
        <div className={styles.cardBack}>
          <div className={styles.cardTag}>ANSWER</div>
          <div className={styles.cardText}>{a}</div>
          <div className={styles.cardHint}>Click to flip back ↑</div>
        </div>
      </div>
    </div>
  )
}

export default function FlashcardsView({ settings, hasIngested }) {
  const [cards, setCards] = useState([])
  const [loading, setLoading] = useState(false)

  const generate = async () => {
    if (!hasIngested) { toast.error('Ingest documents first!'); return }
    setLoading(true)
    try {
      const data = await generateFlashcards({ count: settings.count, model: settings.model })
      setCards(data.flashcards || data)
      toast.success(`${(data.flashcards || data).length} flashcards generated!`)
    } catch (err) {
      toast.error(apiError(err))
    } finally {
      setLoading(false)
    }
  }

  const shuffle = () => {
    setCards(c => [...c].sort(() => Math.random() - 0.5))
    toast('Deck shuffled!', { icon: '🔀' })
  }

  return (
    <div className={styles.view} id="flashcardsView">
      <ViewHeader title="Flashcards" subtitle="Click any card to reveal the answer">
        {cards.length > 0 && <SmallBtn onClick={shuffle} id="shuffleBtn">🔀 Shuffle</SmallBtn>}
      </ViewHeader>

      <GenerateBar
        title="Generate Flashcards"
        description="Creates question-answer pairs for active recall practice."
        btnLabel="Generate Flashcards"
        onGenerate={generate}
        loading={loading}
      />

      {!hasIngested && !cards.length && <NoIngest />}
      {loading && <Spinner label="Building flashcard deck…" />}

      {!loading && cards.length > 0 && (
        <>
          <div className={styles.count} id="cardsCount">
            {cards.length} flashcard{cards.length !== 1 ? 's' : ''}
          </div>
          <div className={styles.grid} id="flashcardGrid">
            {cards.map((c, i) => (
              <FlashCard key={i} q={c.question} a={c.answer} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
