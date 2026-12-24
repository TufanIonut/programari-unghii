import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { profileApi, type AdminClient } from '../api/profile'
import { schedulingApi, type AdminAppointment, type OpenSlot } from '../api/scheduling'
import { buildAgenda } from '../lib/agenda'
import { MONTHS, WEEKDAYS_SHORT, addDaysISO, addMonths, formatDuration, formatLong, monthRange, parseISO, todayISO } from '../lib/dates'
import { CUTICLES, GROWTH, LENGTH, MATERIAL, NAIL_BED, labelOf } from '../lib/profileOptions'
import { Calendar, Chevron, LegendItem, type DayInfo } from './Calendar'
import { ConfirmDialog } from './Dialog'
import { MoveAppointment } from './MoveAppointment'

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback)

/** „08:00” → „8”, „08:30” → „8:30” — pentru textul mic din calendar */
const shortTime = (t: string) => {
  const [h, m] = t.split(':')
  return m === '00' ? String(Number(h)) : `${Number(h)}:${m}`
}

const bookingsText = (n: number) => (n === 1 ? '1 programare' : `${n} programări`)

const PRESETS = [
  { start: '08:00', end: '16:00' },
  { start: '09:00', end: '13:00' },
  { start: '14:00', end: '20:00' },
]

export function ScheduleAdmin() {
  const today = todayISO()
  const t = parseISO(today)
  const [view, setView] = useState({ year: t.year, month: t.month })
  const [daysOff, setDaysOff] = useState<Record<string, string | null>>({})
  const [slots, setSlots] = useState<Record<string, OpenSlot[]>>({})
  const [booked, setBooked] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [monthMessage, setMonthMessage] = useState<string | null>(null)
  const [filling, setFilling] = useState(false)

  const [selected, setSelected] = useState<string>(today)
  const [appointments, setAppointments] = useState<AdminAppointment[] | null>(null)
  const [dayError, setDayError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const [newStart, setNewStart] = useState('08:00')
  const [newEnd, setNewEnd] = useState('16:00')
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const [dialog, setDialog] = useState<{ kind: 'move' | 'cancel'; appointment: AdminAppointment } | { kind: 'day-off' } | null>(null)
  const [dayMessage, setDayMessage] = useState<string | null>(null)

  const loadMonth = useCallback(async (year: number, month: number) => {
    const { from, to } = monthRange(year, month)
    setLoading(true)
    try {
      const [off, open, counts] = await Promise.all([
        schedulingApi.daysOff(from, to),
        schedulingApi.slots(from, to),
        schedulingApi.bookedDays(from, to),
      ])
      setDaysOff(Object.fromEntries(off.map((d) => [d.date, d.note])))
      setBooked(Object.fromEntries(counts.map((d) => [d.date, d.count])))
      const byDay: Record<string, OpenSlot[]> = {}
      for (const s of open) (byDay[s.date] ??= []).push(s)
      setSlots(byDay)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadDay = useCallback(async (iso: string) => {
    setAppointments(null)
    setDayError(null)
    try {
      setAppointments(await schedulingApi.dayAppointments(iso))
    } catch (err) {
      setDayError(errorText(err, 'Nu am putut încărca programările zilei.'))
    }
  }, [])

  useEffect(() => {
    loadMonth(view.year, view.month)
  }, [view, loadMonth])

  useEffect(() => {
    loadDay(selected)
    setNote('')
    setDayMessage(null)
    setOpenId(null)
    setAdding(false)
  }, [selected, loadDay])

  const getDay = (iso: string): DayInfo => {
    const marks = booked[iso] ?? 0
    const past = iso < today
    if (iso in daysOff) return { variant: 'off', hint: daysOff[iso] ?? 'Liber', marks }
    const open = slots[iso] ?? []
    if (open.length === 0) return { variant: past ? 'past' : 'closed', hint: past ? undefined : 'Închis', marks }
    const hours = open.map((s) => `${shortTime(s.start)}–${shortTime(s.end)}`).join(', ')
    return { variant: past ? 'past' : 'available', hint: hours, marks }
  }

  const selectDay = (iso: string) => {
    setSelected(iso)
    const { year, month } = parseISO(iso)
    if (year !== view.year || month !== view.month) setView({ year, month })
  }

  /** Pe telefon ziua e sub calendar: o aducem în vedere, dar lăsăm și calendarul la îndemână. */
  const selectFromCalendar = (iso: string) => {
    selectDay(iso)
    const top = panelRef.current?.getBoundingClientRect().top ?? 0
    if (top > window.innerHeight * 0.6) window.scrollBy({ top: top - window.innerHeight * 0.45, behavior: 'smooth' })
  }

  const isOff = selected in daysOff
  const isPast = selected < today
  const daySlots = slots[selected] ?? []

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setSaving(true)
    setDayError(null)
    try {
      await action()
      setAdding(false)
      await loadMonth(view.year, view.month)
    } catch (err) {
      setDayError(errorText(err, fallback))
    } finally {
      setSaving(false)
    }
  }

  const addSlot = (start: string, end: string) => {
    if (start >= end) {
      setDayError('Ora de început trebuie să fie înaintea celei de final.')
      return
    }
    run(() => schedulingApi.addSlot(selected, start, end), 'Nu am putut adăuga intervalul.')
  }

  const afterChange = async (message: string) => {
    setDialog(null)
    setDayMessage(message)
    await Promise.all([loadMonth(view.year, view.month), loadDay(selected)])
  }

  const fillMonth = async () => {
    const { from, to } = monthRange(view.year, view.month)
    setFilling(true)
    setMonthMessage(null)
    try {
      const { daysFilled } = await schedulingApi.applyStandard(from, to)
      setMonthMessage(
        daysFilled === 0
          ? 'Toate zilele lucrătoare din lună aveau deja intervale.'
          : `Am deschis ${daysFilled === 1 ? 'o zi' : `${daysFilled} zile`} cu programul standard.`,
      )
      await loadMonth(view.year, view.month)
    } catch (err) {
      setMonthMessage(errorText(err, 'Nu am putut completa luna.'))
    } finally {
      setFilling(false)
    }
  }

  const agenda = appointments && buildAgenda(appointments, isPast || isOff ? [] : daySlots)
  const total = appointments?.reduce((sum, a) => sum + (a.price ?? 0), 0) ?? 0
  const presets = PRESETS.filter((p) => !daySlots.some((s) => p.start < s.end && s.start < p.end))

  return (
    <>
      <div className="booking-layout schedule-layout">
        <Calendar
          year={view.year}
          month={view.month}
          getDay={getDay}
          selected={selected}
          onSelect={selectFromCalendar}
          canPrev
          canNext
          onPrev={() => setView((v) => addMonths(v.year, v.month, -1))}
          onNext={() => setView((v) => addMonths(v.year, v.month, 1))}
          loading={loading}
          legend={
            <>
              <LegendItem variant="available">Deschis</LegendItem>
              <span className="legend-item">
                <span className="day-marks" aria-hidden="true">
                  <i />
                </span>
                O programare
              </span>
              <LegendItem variant="off">Zi liberă</LegendItem>
            </>
          }
        />

        <section className="panel day-panel" ref={panelRef} aria-label="Ziua aleasă">
          <header className="day-head">
            <div aria-live="polite">
              <h2 className="slot-title">{formatLong(selected)}</h2>
              <p className="muted">
                {appointments === null ? 'Se încarcă…' : appointments.length === 0 ? 'Nicio programare' : `${bookingsText(appointments.length)} · ${total} lei`}
              </p>
            </div>
            <div className="day-nav">
              <button type="button" className="calendar-nav" onClick={() => selectDay(addDaysISO(selected, -1))} aria-label="Ziua anterioară">
                <Chevron d="M15 5l-7 7 7 7" />
              </button>
              <button type="button" className="calendar-nav" onClick={() => selectDay(addDaysISO(selected, 1))} aria-label="Ziua următoare">
                <Chevron d="M9 5l7 7-7 7" />
              </button>
            </div>
          </header>

          {dayError && <div className="alert" role="alert">{dayError}</div>}
          {dayMessage && <p className="notice" role="status">{dayMessage}</p>}

          {/* ---- agenda ---- */}
          {agenda && agenda.length > 0 && (
            <ol className="agenda">
              {agenda.map((row) => {
                if (row.kind === 'free')
                  return (
                    <li key={`free-${row.start}`} className="agenda-free">
                      <span>{row.start}</span>
                      <span>Liber până la {row.end}</span>
                    </li>
                  )
                const a = row.appointment
                const isOpen = openId === a.id
                return (
                  <li key={a.id} className="agenda-item">
                    <button type="button" className="agenda-toggle" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : a.id)}>
                      <span className="agenda-time">
                        <strong>{a.start}</strong>
                        <small>{a.end}</small>
                      </span>
                      <span className="agenda-who">
                        <strong>{a.clientName}</strong>
                        {a.serviceName && (
                          <small>
                            {a.serviceName}
                            {a.price != null && ` · ${a.price} lei`}
                          </small>
                        )}
                      </span>
                      <Chevron d="M6 9l6 6 6-6" />
                    </button>
                    {isOpen && (
                      <div className="agenda-details">
                        <ClientCard clientId={a.clientId} email={a.email} details={a.details === a.serviceName ? null : a.details} />
                        {!isPast && (
                          <div className="appointment-actions">
                            <button type="button" className="btn btn-primary" aria-label={`Mută programarea: ${a.clientName}, ${a.start}`} onClick={() => setDialog({ kind: 'move', appointment: a })}>
                              Mută
                            </button>
                            <button type="button" className="btn btn-secondary" aria-label={`Anulează programarea: ${a.clientName}, ${a.start}`} onClick={() => setDialog({ kind: 'cancel', appointment: a })}>
                              Anulează
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          )}

          {/* ---- programul zilei ---- */}
          <div className="day-hours">
            <h3>Program</h3>
            {isOff ? (
              <p className="muted">Zi liberă{daysOff[selected] && `: ${daysOff[selected]}`}. Clientele nu se pot programa.</p>
            ) : daySlots.length === 0 ? (
              <p className="muted">{isPast ? 'Ziua a fost închisă.' : 'Închis. Adaugă un interval ca să primești programări.'}</p>
            ) : (
              <ul className="hours-list">
                {daySlots.map((s) => (
                  <li key={s.id}>
                    {s.start} – {s.end}
                    {!isPast && (
                      <button
                        type="button"
                        aria-label={`Închide intervalul ${s.start}–${s.end}`}
                        onClick={() => run(() => schedulingApi.deleteSlot(s.id), 'Nu am putut închide intervalul.')}
                        disabled={saving}
                      >
                        ✕
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {adding && !isPast && !isOff && (
              <div className="window-add">
                {presets.length > 0 && (
                  <div className="window-presets" role="group" aria-label="Intervale rapide">
                    {presets.map((p) => (
                      <button key={p.start} type="button" className="chip" onClick={() => addSlot(p.start, p.end)} disabled={saving}>
                        {shortTime(p.start)}–{shortTime(p.end)}
                      </button>
                    ))}
                  </div>
                )}
                <div className="window-custom">
                  <input type="time" step={600} aria-label="De la" value={newStart} onChange={(e) => setNewStart(e.target.value)} />
                  <span aria-hidden="true">–</span>
                  <input type="time" step={600} aria-label="Până la" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} />
                  <button type="button" className="btn btn-primary" onClick={() => addSlot(newStart, newEnd)} disabled={saving}>
                    Adaugă intervalul
                  </button>
                </div>
              </div>
            )}

            {!isPast && (
              <div className="day-tools">
                {isOff ? (
                  <button type="button" className="btn btn-secondary" onClick={() => run(() => schedulingApi.removeDayOff(selected), 'Nu am putut salva ziua.')} disabled={saving}>
                    Lucrez în ziua asta
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn btn-secondary" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
                      {adding ? 'Renunță' : 'Adaugă interval'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setDialog({ kind: 'day-off' })}>
                      Zi liberă
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        <div className="month-tools">
          <button type="button" className="btn btn-secondary" onClick={fillMonth} disabled={filling} aria-busy={filling}>
            Completează {MONTHS[view.month]} cu programul standard
          </button>
          {monthMessage && <span className="muted" role="status">{monthMessage}</span>}
        </div>
      </div>

      {dialog?.kind === 'move' && (
        <MoveAppointment
          appointment={dialog.appointment}
          date={selected}
          onClose={() => setDialog(null)}
          onMoved={(date, time) => afterChange(`${dialog.appointment.clientName}: mutată ${formatLong(date)}, ora ${time}.`)}
        />
      )}
      {dialog?.kind === 'cancel' && (
        <ConfirmDialog
          title="Anulezi programarea?"
          confirmLabel="Anulează programarea"
          cancelLabel="Păstrează"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await schedulingApi.cancelForClient(dialog.appointment.id)
            await afterChange(`${dialog.appointment.clientName}, ora ${dialog.appointment.start}: anulată.`)
          }}
        >
          <p>
            {dialog.appointment.clientName}, {formatLong(selected)}, {dialog.appointment.start} – {dialog.appointment.end}. Ora se
            eliberează, iar clienta vede anularea în contul ei.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.kind === 'day-off' && (
        <ConfirmDialog
          title="Zi liberă"
          confirmLabel="Marchează zi liberă"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await schedulingApi.setDayOff(selected, note.trim() || undefined)
            await loadMonth(view.year, view.month)
          }}
        >
          <p>{formatLong(selected)}: clientele nu se vor mai putea programa.</p>
          {appointments && appointments.length > 0 && (
            <p className="field-error">Ai {bookingsText(appointments.length)} în ziua asta. Rămân valabile până le muți sau le anulezi.</p>
          )}
          <div className="field">
            <label htmlFor="note">Motiv (opțional)</label>
            <input id="note" maxLength={60} placeholder="Crăciun, concediu…" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}

// ---------------------------------------------------------------- fișa clientei (la click pe nume)

function ClientCard({ clientId, email, details }: { clientId: string; email: string; details?: string | null }) {
  const [data, setData] = useState<AdminClient | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    profileApi
      .adminClient(clientId)
      .then(setData)
      .catch((err) => setError(errorText(err, 'Nu am putut încărca fișa.')))
  }, [clientId])

  if (error) return <div className="alert">{error}</div>
  if (!data) return <p className="muted small">Se încarcă fișa…</p>

  const p = data.profile
  return (
    <div className="client-card">
      {details && (
        <p>
          <strong>Lucrarea programată:</strong> {details}
        </p>
      )}
      {!p ? (
        <p className="muted">Clienta nu are fișă completată.</p>
      ) : (
        <dl>
          <dt>E-mail</dt>
          <dd>{email}</dd>
          {p.age && (
            <>
              <dt>Vârsta</dt>
              <dd>{p.age} ani</dd>
            </>
          )}
          <dt>Cresc</dt>
          <dd>{labelOf(GROWTH, p.growth)}</dd>
          <dt>Pat unghial</dt>
          <dd>{labelOf(NAIL_BED, p.nailBed)}</dd>
          <dt>Cuticule</dt>
          <dd>{labelOf(CUTICLES, p.cuticles)}</dd>
          <dt>Are acum</dt>
          <dd>{labelOf(MATERIAL, p.existingMaterial)}</dd>
          <dt>Lungime</dt>
          <dd>{labelOf(LENGTH, p.length)}</dd>
          {p.wantsDesign && (
            <>
              <dt>Culori</dt>
              <dd>{p.colors}</dd>
              <dt>Modele</dt>
              <dd>{p.models.length ? p.models.join(', ') : '—'}</dd>
            </>
          )}
          {p.preferredDays.length > 0 && (
            <>
              <dt>Preferă</dt>
              <dd>
                {p.preferredDays.map((d) => WEEKDAYS_SHORT[d - 1]).join(', ')}
                {p.preferredFrom && `, ${p.preferredFrom}–${p.preferredTo}`}
              </dd>
            </>
          )}
          {p.notes && (
            <>
              <dt>Observații</dt>
              <dd>{p.notes}</dd>
            </>
          )}
          {data.estimate && (
            <>
              <dt>Acum ar dura</dt>
              <dd>
                {formatDuration(data.estimate.minutes)} · {data.estimate.price} lei
              </dd>
            </>
          )}
        </dl>
      )}
    </div>
  )
}
