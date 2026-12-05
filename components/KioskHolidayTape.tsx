'use client'

import { useSyncExternalStore } from 'react'
import { useMenuLocale } from '@/components/MenuLocaleContext'
import { shouldShowKioskHolidayTape } from '@/lib/kiosk-holiday-tape'
import { t } from '@/lib/menu-i18n'

function subscribe() {
  return () => {}
}

export default function KioskHolidayTape() {
  const { locale } = useMenuLocale()
  const visible = useSyncExternalStore(
    subscribe,
    () => shouldShowKioskHolidayTape(),
    () => false,
  )

  if (!visible) return null

  const label = t(locale, 'holidayTapeLabel')
  const message = t(locale, 'holidayTapeMessage')
  // Duplicate chunk so CSS marquee can loop seamlessly
  const loop = `${message}   ★   `

  return (
    <div className="kiosk-holiday-tape" role="status" aria-live="polite">
      <div className="kiosk-holiday-tape__label">{label}</div>
      <div className="kiosk-holiday-tape__marquee">
        <div className="kiosk-holiday-tape__track">
          <span>{loop.repeat(4)}</span>
          <span aria-hidden="true">{loop.repeat(4)}</span>
        </div>
      </div>
    </div>
  )
}
