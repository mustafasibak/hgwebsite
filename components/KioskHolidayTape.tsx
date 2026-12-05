'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useMenuLocale } from '@/components/MenuLocaleContext'
import { shouldShowKioskHolidayTape } from '@/lib/kiosk-holiday-tape'
import { t } from '@/lib/menu-i18n'

function subscribe() {
  return () => {}
}

/** Pixels per second — readable on a large kiosk screen. */
const SCROLL_PX_PER_SEC = 48

export default function KioskHolidayTape() {
  const { locale } = useMenuLocale()
  const trackRef = useRef<HTMLDivElement>(null)
  const visible = useSyncExternalStore(
    subscribe,
    () => shouldShowKioskHolidayTape(),
    () => false,
  )

  const message = t(locale, 'holidayTapeMessage')
  const loop = `${message}   ★   `

  useEffect(() => {
    if (!visible) return
    const track = trackRef.current
    if (!track) return

    let raf = 0
    let offset = 0
    let last = performance.now()
    let halfWidth = 0

    const measure = () => {
      // Two identical halves — scroll by one half for a seamless loop
      halfWidth = track.scrollWidth / 2
    }

    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(track)

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (halfWidth > 0) {
        offset += SCROLL_PX_PER_SEC * dt
        if (offset >= halfWidth) offset -= halfWidth
        track.style.transform = `translate3d(${-offset}px,0,0)`
      }
      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
    }
  }, [visible, message])

  if (!visible) return null

  return (
    <div className="kiosk-holiday-tape" role="status" aria-live="polite">
      <div className="kiosk-holiday-tape__marquee">
        <div className="kiosk-holiday-tape__track" ref={trackRef}>
          <span>{loop.repeat(4)}</span>
          <span aria-hidden="true">{loop.repeat(4)}</span>
        </div>
      </div>
    </div>
  )
}
