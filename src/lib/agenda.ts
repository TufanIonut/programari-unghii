import type { AdminAppointment, OpenSlot } from '../api/scheduling'

export type AgendaRow =
  | { kind: 'appointment'; start: string; appointment: AdminAppointment }
  | { kind: 'free'; start: string; end: string }

const MIN_GAP = 30 // minute; golurile mai mici sunt doar pauze între cliente

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** Ziua, în ordine: programările și golurile libere din intervalele deschise. */
export function buildAgenda(appointments: AdminAppointment[], windows: OpenSlot[]): AgendaRow[] {
  const sorted = [...appointments].sort((a, b) => a.start.localeCompare(b.start))
  const rows: AgendaRow[] = sorted.map((a) => ({ kind: 'appointment', start: a.start, appointment: a }))
  const addFree = (start: string, end: string) => {
    if (toMin(end) - toMin(start) >= MIN_GAP) rows.push({ kind: 'free', start, end })
  }
  for (const w of windows) {
    let cursor = w.start
    for (const a of sorted) {
      if (a.end <= cursor || a.start >= w.end) continue
      addFree(cursor, a.start)
      cursor = a.end
    }
    addFree(cursor, w.end)
  }
  return rows.sort((a, b) => a.start.localeCompare(b.start))
}
