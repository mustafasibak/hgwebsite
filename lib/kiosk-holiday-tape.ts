/**
 * Betriebsurlaub notice window (Europe/Berlin calendar dates).
 * Visible as advance notice until reopening day starts.
 */
export const KIOSK_HOLIDAY_TAPE = {
  /** Inclusive first calendar day the tape may show (advance notice). */
  showFrom: '2026-12-05',
  /** Inclusive last calendar day closed (tape still shows). */
  closedUntil: '2027-01-01',
  /** First day open again — tape hides from this date. */
  reopenOn: '2027-01-02',
} as const

function berlinYmd(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Whether the kiosk holiday tape should render for the given instant. */
export function shouldShowKioskHolidayTape(now = new Date()): boolean {
  const today = berlinYmd(now)
  return today >= KIOSK_HOLIDAY_TAPE.showFrom && today < KIOSK_HOLIDAY_TAPE.reopenOn
}
