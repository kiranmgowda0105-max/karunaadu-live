import { allLanguages, type Language } from './languages.ts'

/** Every language in its own letters, so people find theirs even if they can't read the rest. */
export default function LanguagePicker({ value, onPick }: { value: Language; onPick: (language: Language) => void }) {
  return (
    <select value={value} onChange={(e) => onPick(e.target.value)}>
      {allLanguages().map(({ code, name, english }) => (
        <option key={code} value={code}>{name === english ? name : `${name} · ${english}`}</option>
      ))}
    </select>
  )
}
