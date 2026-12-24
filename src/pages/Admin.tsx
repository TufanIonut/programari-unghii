import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ApiError } from '../api/client'
import { schedulingApi, type SalonSettings } from '../api/scheduling'
import { LoyaltyAdmin } from '../components/LoyaltyAdmin'
import { ScheduleAdmin } from '../components/ScheduleAdmin'
import { ServicesAdmin } from '../components/ServicesAdmin'
import { WEEKDAYS_LONG } from '../lib/dates'

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback)

const TABS = [
  { id: 'program', label: 'Calendar' },
  { id: 'fidelitate', label: 'Card de fidelitate' },
  { id: 'reguli', label: 'Program standard' },
  { id: 'preturi', label: 'Servicii și prețuri' },
]

export function Admin() {
  // secțiunea stă în adresă (#preturi), ca linkurile și butonul „înapoi” să meargă
  const { hash } = useLocation()
  const tab = TABS.find((t) => `#${t.id}` === hash)?.id ?? 'program'

  // pe telefon meniul se derulează: aducem secțiunea curentă în vedere
  const tabsRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = tabsRef.current
    const current = nav?.querySelector<HTMLElement>('[aria-current]')
    if (nav && current) nav.scrollLeft = current.offsetLeft - nav.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2
  }, [tab])

  return (
    <section>
      <header className="page-intro has-tabs">
        <h1>Administrare</h1>
        <nav ref={tabsRef} className="tabs" aria-label="Secțiuni">
          {TABS.map((t) => (
            <Link key={t.id} to={`#${t.id}`} aria-current={t.id === tab ? 'page' : undefined}>
              {t.label}
            </Link>
          ))}
        </nav>
      </header>

      {tab === 'program' && <ScheduleAdmin />}
      {tab === 'fidelitate' && <LoyaltyAdmin />}
      {tab === 'reguli' && <SettingsForm />}
      {tab === 'preturi' && <ServicesAdmin />}
    </section>
  )
}

// ---------------------------------------------------------------- setări

function SettingsForm() {
  const [settings, setSettings] = useState<SalonSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    schedulingApi
      .settings()
      .then(setSettings)
      .catch((err) => setError(errorText(err, 'Nu am putut încărca setările.')))
  }, [])

  if (!settings) return error ? <div className="alert">{error}</div> : <p className="muted">Se încarcă…</p>

  const set = <K extends keyof SalonSettings>(key: K, value: SalonSettings[K]) => {
    setSettings({ ...settings, [key]: value })
    setSaved(false)
  }

  const toggleDay = (isoDay: number) =>
    set(
      'workDays',
      settings.workDays.includes(isoDay)
        ? settings.workDays.filter((d) => d !== isoDay)
        : [...settings.workDays, isoDay].sort(),
    )

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (settings.workStart >= settings.workEnd) {
      setError('Ora de început trebuie să fie înaintea celei de final.')
      return
    }
    if (settings.workDays.length === 0) {
      setError('Alege cel puțin o zi lucrătoare.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      setSettings(await schedulingApi.saveSettings(settings))
      setSaved(true)
    } catch (err) {
      setError(errorText(err, 'Nu am putut salva setările.'))
    } finally {
      setSaving(false)
    }
  }

  const number = (key: keyof SalonSettings, label: string, hint: string, min: number, max: number) => (
    <div className="field">
      <label htmlFor={key}>{label}</label>
      <input
        id={key}
        type="number"
        min={min}
        max={max}
        value={settings[key] as number}
        onChange={(e) => set(key, Number(e.target.value) as never)}
      />
      <span className="muted" style={{ fontSize: '0.85rem' }}>
        {hint}
      </span>
    </div>
  )

  return (
    <form className="settings-form" onSubmit={submit} noValidate>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <p className="muted">
        Programul standard se folosește doar la „Completează luna”: deschide automat intervalul de mai jos în zilele
        bifate. Fiecare zi o poți modifica apoi separat din calendar.
      </p>

      <div className="form-row">
        <div className="field">
          <label htmlFor="workStart">Începe la</label>
          <input id="workStart" type="time" step={600} value={settings.workStart} onChange={(e) => set('workStart', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="workEnd">Termină la</label>
          <input id="workEnd" type="time" step={600} value={settings.workEnd} onChange={(e) => set('workEnd', e.target.value)} />
        </div>
      </div>

      <fieldset className="weekday-picker">
        <legend>Zile lucrătoare</legend>
        {WEEKDAYS_LONG.map((name, i) => (
          <label key={name} className={`chip${settings.workDays.includes(i + 1) ? ' is-on' : ''}`}>
            <input type="checkbox" checked={settings.workDays.includes(i + 1)} onChange={() => toggleDay(i + 1)} />
            {name}
          </label>
        ))}
      </fieldset>

      <div className="settings-grid">
        {number('breakMinutes', 'Pauză între cliente (min)', 'Se adaugă după fiecare lucrare.', 0, 120)}
        {number('defaultDurationMinutes', 'Durată lucrare (min)', 'Până calculăm durata din fișa clientei.', 15, 480)}
        {number('minNoticeHours', 'Programare cu minim (ore) înainte', 'Clientele nu se pot programa mai aproape de atât.', 0, 168)}
        {number('bookingWindowDays', 'Programări cu maxim (zile) înainte', 'Cât de departe se vede calendarul.', 1, 365)}
      </div>

      <div className="settings-actions">
        <button type="submit" className="btn btn-primary" disabled={saving} aria-busy={saving}>
          {saving ? 'Se salvează…' : 'Salvează'}
        </button>
        {saved && <span className="muted">Salvat.</span>}
      </div>
    </form>
  )
}
