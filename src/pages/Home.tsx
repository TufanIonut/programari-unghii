import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { loyaltyApi, type LoyaltyCard } from '../api/loyalty'
import { profileApi, type Pricing, type WorkEstimate } from '../api/profile'
import { schedulingApi, type Appointment, type DayAvailability } from '../api/scheduling'
import { useAuth } from '../auth/context'
import { Calendar, LegendItem, type DayInfo } from '../components/Calendar'
import { NailSwatch } from '../components/NailSwatch'
import { StampDots } from '../components/LoyaltyCard'
import { visitsLeftText } from '../lib/loyalty'
import { addDaysISO, addMonths, formatDuration, formatLong, formatShort, monthRange, parseISO, todayISO } from '../lib/dates'
import { DEFAULT_POLISH } from '../lib/polish'

const MAX_MONTHS_AHEAD = 3

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function slotsHint(n: number) {
  return n === 1 ? '1 loc liber' : `${n} locuri libere`
}

export function Home() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const today = parseISO(todayISO())

  // fișa clientei: undefined = încă nu știm, null = nu are fișă (clientă nouă)
  const [work, setWork] = useState<WorkEstimate | null | undefined>(undefined)
  const isClient = user?.role === 'client'

  const [card, setCard] = useState<LoyaltyCard | null>(null)

  useEffect(() => {
    if (!isClient) {
      setWork(undefined)
      setCard(null)
      return
    }
    loyaltyApi.card().then(setCard).catch(() => setCard(null))
    profileApi
      .get()
      .then((r) => setWork(r?.estimate ?? null))
      .catch(() => setWork(undefined))
  }, [isClient])

  const [view, setView] = useState({ year: today.year, month: today.month })
  const [days, setDays] = useState<Record<string, DayAvailability>>({})
  const [duration, setDuration] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nextSlot, setNextSlot] = useState<{ date: string; time: string } | null | undefined>(undefined)
  const [pricing, setPricing] = useState<Pricing | null>(null)

  useEffect(() => {
    profileApi.pricing().then(setPricing).catch(() => setPricing(null))
  }, [])

  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [booking, setBooking] = useState(false)
  const [bookError, setBookError] = useState<string | null>(null)
  const [booked, setBooked] = useState<Appointment | null>(null)

  const loadMonth = useCallback(async (year: number, month: number) => {
    const { from, to } = monthRange(year, month)
    setLoading(true)
    setLoadError(null)
    try {
      const data = await schedulingApi.availability(from, to)
      setDuration(data.durationMinutes)
      setDays(Object.fromEntries(data.days.map((d) => [d.date, d])))
    } catch {
      setLoadError('Nu am putut încărca calendarul. Reîncarcă pagina.')
    } finally {
      setLoading(false)
    }
  }, [])

  /** Primul loc liber din următoarele ~6 săptămâni — pentru panoul gol și butonul de pe telefon. */
  const loadNextSlot = useCallback(async () => {
    try {
      const start = todayISO()
      const data = await schedulingApi.availability(start, addDaysISO(start, 45))
      const first = data.days.find((d) => d.status === 'available' && d.slots.length > 0)
      setNextSlot(first ? { date: first.date, time: first.slots[0] } : null)
    } catch {
      setNextSlot(null)
    }
  }, [])

  useEffect(() => {
    loadMonth(view.year, view.month)
  }, [view, loadMonth])

  useEffect(() => {
    loadNextSlot()
  }, [loadNextSlot])

  // revenire din fișă cu ziua aleasă înainte
  const returnedDay = (location.state as { day?: string } | null)?.day
  useEffect(() => {
    if (!returnedDay || work === undefined) return
    const { year, month } = parseISO(returnedDay)
    setView({ year, month })
    setSelectedDay(returnedDay)
    setSelectedTime(null)
    navigate('.', { replace: true, state: null })
  }, [returnedDay, work, navigate])

  // după ce se încarcă luna, alegem automat prima oră a zilei selectate
  useEffect(() => {
    if (selectedDay && !selectedTime && days[selectedDay]?.slots.length) setSelectedTime(days[selectedDay].slots[0])
  }, [days, selectedDay, selectedTime])

  const monthsAhead = (view.year - today.year) * 12 + (view.month - today.month)
  const goMonth = (delta: number) => setView((v) => addMonths(v.year, v.month, delta))

  const getDay = useCallback(
    (iso: string): DayInfo => {
      const d = days[iso]
      if (!d) return { variant: 'past', disabled: true }
      switch (d.status) {
        case 'available':
          return { variant: 'available', hint: slotsHint(d.slots.length) }
        case 'full':
          return { variant: 'full', hint: 'Complet', disabled: true }
        case 'day_off':
          return { variant: 'off', hint: 'Liber', disabled: true }
        case 'closed':
          return { variant: 'closed', disabled: true }
        default:
          return { variant: 'past', disabled: true }
      }
    },
    [days],
  )

  const selectDay = (iso: string, time?: string) => {
    // clientă nouă: întâi fișa (din ea aflăm durata), apoi revine la ziua aleasă
    if (isClient && work === null) {
      navigate('/fisa', { state: { day: iso } })
      return
    }
    setSelectedDay(iso)
    setSelectedTime(time ?? days[iso]?.slots[0] ?? null)
    setBookError(null)
    setBooked(null)
  }

  const openNextSlot = () => {
    if (!nextSlot) return
    const { year, month } = parseISO(nextSlot.date)
    setView({ year, month })
    selectDay(nextSlot.date, nextSlot.time)
    document.getElementById('calendar')?.scrollIntoView({ behavior: 'smooth' })
  }

  const closeSheet = () => {
    setSelectedDay(null)
    setBooked(null)
  }

  const confirm = async () => {
    if (!selectedDay || !selectedTime) return
    setBooking(true)
    setBookError(null)
    try {
      const appointment = await schedulingApi.book(selectedDay, selectedTime)
      setBooked(appointment)
      setSelectedDay(null)
      setSelectedTime(null)
    } catch (err) {
      setBookError(err instanceof ApiError ? err.message : 'Nu am putut face programarea. Mai încearcă o dată.')
    } finally {
      setBooking(false)
      loadMonth(view.year, view.month)
      loadNextSlot()
    }
  }

  const slots = useMemo(() => (selectedDay ? (days[selectedDay]?.slots ?? []) : []), [days, selectedDay])
  const sheetOpen = selectedDay !== null || booked !== null

  return (
    <>
      <section className="home-intro">
        <div>
          <h1>Alege ziua, noi îți păstrăm locul</h1>
          <p>Vezi doar orele în care încape lucrarea ta. Plătești la salon.</p>
        </div>
        {nextSlot && (
          <button type="button" className="btn btn-primary next-slot-mobile" onClick={openNextSlot}>
            Primul loc: {formatShort(nextSlot.date)}, {nextSlot.time}
          </button>
        )}
      </section>

      <section id="calendar" className="booking-layout">
        <div>
          {loadError && <div className="alert">{loadError}</div>}
          <Calendar
            year={view.year}
            month={view.month}
            getDay={getDay}
            selected={selectedDay}
            onSelect={(iso) => selectDay(iso)}
            canPrev={monthsAhead > 0}
            canNext={monthsAhead < MAX_MONTHS_AHEAD}
            onPrev={() => goMonth(-1)}
            onNext={() => goMonth(1)}
            loading={loading}
            legend={
              <>
                <LegendItem variant="available">Ore libere</LegendItem>
                <LegendItem variant="full">Complet</LegendItem>
                <LegendItem variant="off">Salon închis</LegendItem>
              </>
            }
          />
        </div>

        <div className={`sheet-backdrop${sheetOpen ? ' is-open' : ''}`} onClick={closeSheet} aria-hidden="true" />

        <aside className={`panel slot-panel as-sheet${sheetOpen ? ' is-open' : ''}`} aria-live="polite">
          {sheetOpen && (
            <button type="button" className="sheet-close" onClick={closeSheet} aria-label="Închide">
              ✕
            </button>
          )}

          {booked ? (
            <div className="booking-success">
              <h2>Te-am programat</h2>
              <p>
                <strong>{capitalize(formatLong(booked.date))}</strong>, de la <strong>{booked.start}</strong> la {booked.end}.
              </p>
              {booked.serviceName && (
                <p className="work-tag">
                  {booked.serviceName}
                  {booked.price != null && ` · ${booked.price} lei`}
                </p>
              )}
              <p className="muted">Plata se face în ziua programării, la salon.</p>
              <Link to="/profil" className="btn btn-secondary">
                Programările mele
              </Link>
            </div>
          ) : !selectedDay ? (
            <div className="slot-empty">
              <h2>Alege o zi</h2>
              <p className="muted">Zilele colorate au ore libere.</p>
              {nextSlot && (
                <>
                  <h3 className="panel-subtitle">Primul loc liber</h3>
                  <p>
                    {capitalize(formatLong(nextSlot.date))}, ora {nextSlot.time}
                  </p>
                  <button type="button" className="btn btn-primary btn-block" onClick={openNextSlot}>
                    Alege ora asta
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <h2 className="slot-title">{formatLong(selectedDay)}</h2>
              {work ? (
                <p className="work-tag">
                  {work.serviceName} · {formatDuration(work.minutes)} · {work.price} lei
                </p>
              ) : (
                duration && <p className="muted">Lucrarea durează aproximativ {formatDuration(duration)}.</p>
              )}

              {slots.length === 0 ? (
                <p className="muted">{loading ? 'Se încarcă orele…' : 'Ziua asta s-a ocupat între timp. Alege altă zi.'}</p>
              ) : (
                <div className="slot-list" role="radiogroup" aria-label="Ora de început">
                  {slots.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={t === selectedTime}
                      className={`slot${t === selectedTime ? ' is-selected' : ''}`}
                      onClick={() => setSelectedTime(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}

              {bookError && (
                <div className="alert" role="alert">
                  {bookError}
                </div>
              )}

              {!user ? (
                <div className="slot-auth">
                  <p className="muted">Ca să rezervi ora, intră în cont sau fă-ți unul în câteva secunde.</p>
                  <Link to="/autentificare" state={{ from: '/' }} className="btn btn-primary btn-block">
                    Intră în cont
                  </Link>
                  <Link to="/inregistrare" className="btn btn-secondary btn-block">
                    Cont nou
                  </Link>
                </div>
              ) : user.role === 'admin' ? (
                <p className="muted">Ești logată ca administratoare. Programările se fac din contul clientei.</p>
              ) : (
                slots.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    onClick={confirm}
                    disabled={!selectedTime || booking}
                    aria-busy={booking}
                  >
                    {booking ? 'Se programează…' : `Programează-mă la ${selectedTime}`}
                  </button>
                )
              )}
            </>
          )}
        </aside>
      </section>

      {pricing && (
        <section className="home-section">
          <div>
            <h2>Servicii și prețuri</h2>
            <p>Prețul final depinde de lungime și de modele.</p>
          </div>
          <ul className="price-list">
            {pricing.services.map((x) => (
              <li key={x.code}>
                <NailSwatch color={x.color ?? DEFAULT_POLISH} />
                <span>{x.name}</span>
                <strong>{x.price} lei</strong>
                <small>{formatDuration(x.minutes)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {user?.role !== 'admin' && (
        <section className="home-section">
          <div>
            <h2>Contul tău</h2>
          </div>
          <div className="home-notes">
            <div>
              <h3>{work ? work.serviceName : 'Fișa ta'}</h3>
              <p>
                {work
                  ? `${formatDuration(work.minutes)}, ${work.price} lei`
                  : 'Răspunzi la câteva întrebări și afli cât durează și cât costă lucrarea ta.'}
              </p>
              <Link to={user ? '/fisa' : '/inregistrare'}>{work ? 'Modifică fișa' : 'Completează fișa'}</Link>
            </div>
            <div>
              <h3>Card de fidelitate</h3>
              {card && <StampDots stamps={card.stamps} required={card.required} />}
              <p>{card ? visitsLeftText(card) : 'Fiecare vizită se bifează cu un cod QR. La cardul plin primești o recompensă.'}</p>
              <Link to={user ? '/profil#card' : '/inregistrare'}>{card ? 'Vezi cardul' : 'Fă-ți cont'}</Link>
            </div>
          </div>
        </section>
      )}
    </>
  )
}
