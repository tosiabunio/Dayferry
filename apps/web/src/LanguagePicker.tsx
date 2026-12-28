import { language, languages, msg, setLanguage } from './i18n.ts';
export function LanguagePicker() {
  return (
    <label className="language-picker">
      {msg('Language')}
      <select
        className="input"
        value={language()}
        onChange={(event) => setLanguage(event.target.value)}
      >
        {Object.entries(languages).map(([code, entry]) => (
          <option key={code} value={code} lang={code}>
            {entry.name}
          </option>
        ))}
      </select>
    </label>
  );
}
