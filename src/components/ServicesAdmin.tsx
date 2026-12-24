import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { profileApi, type PriceItem, type Pricing, type Service } from '../api/profile'
import { formatDuration } from '../lib/dates'
import { DEFAULT_POLISH, POLISH } from '../lib/polish'
import { Dialog } from './Dialog'
import { NailSwatch } from './NailSwatch'

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Nu am putut salva. Mai încearcă o dată.')
const perHour = (s: Service) => Math.round((s.price * 60) / s.minutes)
const QUICK_MINUTES = [30, 45, 60, 90, 120, 150]

export function ServicesAdmin() {
  const [pricing, setPricing] = useState<Pricing | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Service | 'new' | null>(null)

  useEffect(() => {
    profileApi
      .pricing()
      .then(setPricing)
      .catch(() => setError('Nu am putut încărca serviciile.'))
  }, [])

  if (!pricing) return error ? <div className="alert">{error}</div> : <p className="muted">Se încarcă…</p>

  const saveServices = async (services: Service[]) => {
    setPricing(await profileApi.savePricing({ ...pricing, services }))
    setEditing(null)
  }

  return (
    <>
      <div className="section-head">
        <div>
          <h2>Servicii</h2>
          <p className="muted">Clientele le văd pe prima pagină și aleg unul în fișă.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          Adaugă serviciu
        </button>
      </div>

      <ul className="service-grid">
        {pricing.services.map((s) => (
          <li key={s.code}>
            <button type="button" className="service-tile" onClick={() => setEditing(s)} aria-label={`Modifică: ${s.name}, ${s.price} lei, ${formatDuration(s.minutes)}`}>
              <NailSwatch color={s.color ?? DEFAULT_POLISH} />
              <span className="service-name">{s.name}</span>
              <span className="service-price">{s.price} lei</span>
              <span className="service-meta">
                {formatDuration(s.minutes)} · {perHour(s)} lei pe oră
              </span>
            </button>
          </li>
        ))}
      </ul>

      <ExtrasForm pricing={pricing} onSaved={setPricing} />

      {editing && (
        <ServiceDialog
          service={editing === 'new' ? null : editing}
          isLast={pricing.services.length === 1}
          onClose={() => setEditing(null)}
          onSave={(s) =>
            saveServices(editing === 'new' ? [...pricing.services, s] : pricing.services.map((x) => (x.code === s.code ? s : x)))
          }
          onDelete={(s) => saveServices(pricing.services.filter((x) => x.code !== s.code))}
        />
      )}
    </>
  )
}

// ---------------------------------------------------------------- adaugă / modifică un serviciu

interface ServiceDialogProps {
  service: Service | null
  isLast: boolean
  onClose: () => void
  onSave: (s: Service) => Promise<void>
  onDelete: (s: Service) => Promise<void>
}

function ServiceDialog({ service, isLast, onClose, onSave, onDelete }: ServiceDialogProps) {
  const [name, setName] = useState(service?.name ?? '')
  // text, nu număr, ca să se poată goli câmpul cât scrii
  const [price, setPrice] = useState(service ? String(service.price) : '')
  const [minutes, setMinutes] = useState(service ? String(service.minutes) : '')
  const [color, setColor] = useState(service?.color ?? DEFAULT_POLISH)
  const [byLength, setByLength] = useState(service?.byLength ?? false)
  const [includesRemoval, setIncludesRemoval] = useState(service?.includesRemoval ?? false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Scrie numele serviciului.')
    if (price === '') return setError('Scrie prețul.')
    if (minutes === '') return setError('Scrie durata în minute.')
    run(() =>
      onSave({ code: service?.code ?? '', name: name.trim(), price: Number(price), minutes: Number(minutes), color, byLength, includesRemoval }),
    )
  }

  const close = busy ? () => {} : onClose
  const alert = error && (
    <div className="alert" role="alert">
      {error}
    </div>
  )

  if (deleting && service)
    return (
      <Dialog key="delete" title={`Ștergi „${service.name}”?`} onClose={close}>
        <p>Programările deja făcute rămân. Clientele care îl au în fișă vor alege alt serviciu.</p>
        {alert}
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setDeleting(false)} disabled={busy}>
            Păstrează
          </button>
          <button type="button" className="btn btn-primary" onClick={() => run(() => onDelete(service))} disabled={busy} aria-busy={busy}>
            Șterge serviciul
          </button>
        </div>
      </Dialog>
    )

  return (
    <Dialog key="edit" title={service ? 'Modifică serviciul' : 'Serviciu nou'} onClose={close} wide>
      <form onSubmit={submit} onChange={() => setError(null)} noValidate>
        <div className="service-form-top">
          <NailSwatch color={color} />
          <div className="field">
            <label htmlFor="service-name">Nume</label>
            <input id="service-name" maxLength={60} placeholder="ex. Ojă semipermanentă" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        </div>

        <fieldset className="polish-picker">
          <legend>Culoare</legend>
          {POLISH.map((p) => (
            <label key={p.color} title={p.name}>
              <input type="radio" name="polish" checked={color === p.color} onChange={() => setColor(p.color)} />
              <span style={{ background: p.color }} />
              <span className="sr-only">{p.name}</span>
            </label>
          ))}
        </fieldset>

        <div className="form-row">
          <div className="field">
            <label htmlFor="service-price">Preț (lei)</label>
            <input id="service-price" type="number" inputMode="numeric" min={0} max={10000} value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="service-minutes">Durată (minute)</label>
            <input id="service-minutes" type="number" inputMode="numeric" min={5} max={480} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </div>
        </div>
        <div className="quick-minutes" role="group" aria-label="Durate rapide">
          {QUICK_MINUTES.map((m) => (
            <button key={m} type="button" className={`chip${minutes === String(m) ? ' is-on' : ''}`} aria-pressed={minutes === String(m)} onClick={() => {
                setMinutes(String(m))
                setError(null)
              }}
            >
              {m}
            </button>
          ))}
        </div>

        <label className="consent">
          <input type="checkbox" checked={byLength} onChange={(e) => setByLength(e.target.checked)} />
          <span>Unghiile lungi costă în plus</span>
        </label>
        <label className="consent">
          <input type="checkbox" checked={includesRemoval} onChange={(e) => setIncludesRemoval(e.target.checked)} />
          <span>Îndepărtarea materialului vechi e inclusă în preț</span>
        </label>

        {alert}
        <div className="dialog-actions">
          {service && !isLast && (
            <button type="button" className="btn btn-ghost dialog-delete" onClick={() => setDeleting(true)} disabled={busy}>
              Șterge
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Renunță
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
            {service ? 'Salvează' : 'Adaugă'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

// ---------------------------------------------------------------- adaosuri (lista e fixă: sunt legate de întrebările din fișă)

function ExtrasForm({ pricing, onSaved }: { pricing: Pricing; onSaved: (p: Pricing) => void }) {
  const [draft, setDraft] = useState<PriceItem[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const extras = draft ?? pricing.extras

  const update = (code: string, field: 'minutes' | 'price', value: number) => {
    setDraft(extras.map((i) => (i.code === code ? { ...i, [field]: value } : i)))
    setMessage(null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      onSaved(await profileApi.savePricing({ ...pricing, extras }))
      setDraft(null)
      setMessage('Salvat.')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="extras" onSubmit={submit} noValidate>
      <div>
        <h2>Adaosuri</h2>
        <p className="muted">Se adaugă singure la serviciu, după ce răspunde clienta în fișă.</p>
      </div>
      <div>
        <ul className="extras-list">
          {extras.map((i) => (
            <li key={i.code}>
              <span>{i.name}</span>
              <label className="unit-input">
                <input type="number" inputMode="numeric" min={0} max={480} aria-label={`Minute în plus: ${i.name}`} value={i.minutes} onChange={(e) => update(i.code, 'minutes', Number(e.target.value))} />
                <span>min</span>
              </label>
              <label className="unit-input">
                <input type="number" inputMode="numeric" min={0} max={10000} aria-label={`Lei în plus: ${i.name}`} value={i.price} onChange={(e) => update(i.code, 'price', Number(e.target.value))} />
                <span>lei</span>
              </label>
            </li>
          ))}
        </ul>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <div className="settings-actions">
          <button type="submit" className="btn btn-secondary" disabled={!draft || saving} aria-busy={saving}>
            Salvează adaosurile
          </button>
          {message && <span className="muted" role="status">{message}</span>}
        </div>
      </div>
    </form>
  )
}
