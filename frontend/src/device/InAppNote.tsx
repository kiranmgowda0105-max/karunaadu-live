import { useState } from 'react'
import { useText } from '../text/text.ts'
import { browserLink, isAndroid, isInsideApp } from './browser.ts'

/** Shown when the game was opened inside Instagram, X or a similar app. */
export default function InAppNote() {
  const t = useText()
  const [copied, setCopied] = useState(false)
  if (!isInsideApp()) return null
  return (
    <div className="in-app" role="note">
      <p>{copied ? t('copied') : t('inApp')}</p>
      {isAndroid() && <a href={browserLink()}>{t('openBrowser')}</a>}
      <button type="button" onClick={() => void navigator.clipboard.writeText(location.href).then(() => setCopied(true)).catch(() => prompt(t('copyLink'), location.href))}>
        {t('copyLink')}
      </button>
    </div>
  )
}
