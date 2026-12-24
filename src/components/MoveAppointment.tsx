import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { schedulingApi, type AdminAppointment, type DayAvailability } from '../api/scheduling'
import { addMonths, formatLong, monthRange, parseISO, todayISO } from '../lib/dates'
import { Calendar, type DayInfo } from './Calendar'
import { Dialog } from './Dialog'

interface MoveAppointmentProps {
  appointment: AdminAppointment
  date: string
  onClose: () => void
  onMoved: (date: string, time: string) => void
}

/** Proprietara alege altă zi și oră; apar doar orele în care încape lucrarea. */
export function MoveAppointment({ appointment, date, onClose, onMoved }: MoveAppointmentProps) {
  const now = parseISO(todayISO())
  const start = parseISO(date)
  const [view, setView] = useState({ year: start.year, month: start.month })
  const [days, setDays] = useState<Record<string, DayAvailability>>({})
  const [loading, setLoading] = useState(true)
  const [day, setDay] = useState(date)
  const [time, setTime] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let stale = false
    const { from, to } = monthRange(view.year, view.month)
    setLoading(true)
    schedulingApi
      .moveOptions(appointment.id, from, to)
      .then((a) => !stale && setDays((old) => ({ ...old, ...Object.fromEntries(a.days.map((d) => [d.date, d])) })))
      .catch(() => !stale && setError('Nu am putut încărca orele libere.'))
      .finally(() => !stale && setLoading(false))
    return () => {
      stale = true
    }
  }, [view, appointment.id])

  const getDay = (iso: string): DayInfo => {
    const status = days[iso]?.status
    if (status === 'available') return { variant: 'available' }
    return { variant: status === 'full' ? 'full' : status === 'day_off' ? 'off' : 'past', disabled: true }
  }

  const slots = days[day]?.slots ?? []

  const save = async () => {
    if (!time) return
    setSaving(true)
    setError(null)
    try {
      await schedulingApi.move(appointment.id, day, time)
      onMoved(day, time)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu am putut muta programarea.')
      setSaving(false)
    }
  }

  return (
    <Dialog title={`Mută programarea: ${appointment.clientName}`} onClose={saving ? () => {} : onClose} wide>
      <p className="muted">
        Acum: {formatLong(date)}, {appointment.start} – {appointment.end}
      </p>
      <Calendar
        year={view.year}
        month={view.month}
        getDay={getDay}
        selected={day}
        onSelect={(iso) => {
          setDay(iso)
          setTime(null)
        }}
        canPrev={view.year * 12 + view.month > now.year * 12 + now.month}
        canNext
        onPrev={() => setView((v) => addMonths(v.year, v.month, -1))}
        onNext={() => setView((v) => addMonths(v.year, v.month, 1))}
        loading={loading}
      />

      <h3 className="panel-subtitle" aria-live="polite">Ore libere {formatLong(day)}</h3>
      {slots.length === 0 ? (
        <p className="muted">{loading ? 'Se încarcă orele…' : 'Nicio altă oră liberă. Alege o zi colorată.'}</p>
      ) : (
        <div className="slot-list" role="group" aria-label="Ora nouă">
          {slots.map((t) => (
            <button key={t} type="button" aria-pressed={t === time} className={`slot${t === time ? ' is-selected' : ''}`} onClick={() => setTime(t)}>
              {t}
            </button>
          ))}
        </div>
      )}

      {error && <div className="alert" role="alert">{error}</div>}
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
          Renunță
        </button>
        <button type="button" className="btn btn-primary" onClick={save} disabled={!time || saving} aria-busy={saving}>
          {time ? `Mută la ${time}` : 'Alege ora'}
        </button>
      </div>
    </Dialog>
  )
}
