import type { Phrase } from './aiTalk.ts'
import { useText } from '../../text/text.ts'
import { playVoice } from './lines.ts'
import { toggleSaved, useSavedPhrases } from './savedPhrases.ts'

/** One Kannada phrase with its reading, meaning, sound and a star. */
export default function PhraseRow({ phrase, onUse, onTest }: { phrase: Phrase; onUse?: () => void; onTest?: (phrase: Phrase) => void }) {
  const t = useText()
  const saved = useSavedPhrases().some((one) => one.kannada === phrase.kannada)
  const { voice } = phrase
  return (
    <div className="phrase">
      <p>
        <strong lang="kn">{phrase.kannada}</strong>
        <span>{phrase.say}</span>
        <em>{phrase.meaning}</em>
      </p>
      <div className="phrase-buttons">
        {voice && <button type="button" onClick={() => void playVoice(voice)}>🔊 {t('listen')}</button>}
        {voice && <button type="button" onClick={() => void playVoice(voice, true)}>{t('slowly')}</button>}
        {onUse && <button type="button" onClick={onUse}>{t('sendThis')}</button>}
        {onTest && phrase.id && <button type="button" onClick={() => onTest(phrase)}>⭐ {t('fromMemory')}</button>}
        <button type="button" aria-pressed={saved} aria-label={saved ? 'Remove from my phrases' : 'Save to my phrases'} onClick={() => toggleSaved(phrase)}>
          {saved ? '★' : '☆'}
        </button>
      </div>
    </div>
  )
}
