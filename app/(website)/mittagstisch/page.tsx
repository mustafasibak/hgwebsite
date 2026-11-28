import { site } from '@/lib/site'
import { getWeekPlan, lunchDayForToday } from '@/lib/mittagstisch'

export const metadata = {
  title: 'Mittagstisch – HHanse Grill Hamburg Bergedorf',
  description: 'Wöchentlich wechselnder Mittagstisch – immer ab 11:00 Uhr, solange der Vorrat reicht.',
}

/** Refresh within a minute of CMS edits on the old site. */
export const revalidate = 60

function formatPrice(p: number) {
  return p.toFixed(2).replace('.', ',') + ' €'
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']

export default async function MittagstischPage() {
  const { week } = await getWeekPlan()
  const todayPlan = lunchDayForToday(week)

  return (
    <div className="container" style={{ padding: '32px 20px 48px' }}>
      <div className="section-title">Mittagstisch</div>

      <div className="info-box" style={{ borderTop: 'none', marginBottom: 24 }}>
        <p style={{ fontSize: '0.95rem', lineHeight: 1.8 }}>
          Unser Mittagstisch wechselt täglich – jeden Tag vier frisch zubereitete
          Gerichte zum günstigen Preis.
        </p>
        <p style={{ marginTop: 10, fontWeight: 700, color: 'var(--accent-dark)' }}>
          Mo – So · ab 11:30 Uhr · solange der Vorrat reicht
        </p>
      </div>

      <div style={{ display: 'grid', gap: 16 }}>
        {todayPlan ? (
          <div
            className="info-box"
            style={{
              padding: 0,
              overflow: 'hidden',
              borderColor: 'var(--accent)',
              boxShadow: '0 2px 12px rgba(224, 112, 0, 0.25)',
            }}
          >
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
              padding: '10px 20px',
              background: 'var(--accent)',
              color: '#fff',
              borderBottom: '2px solid var(--border)',
            }}>
              <span style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                {todayPlan.day}
                <span style={{
                  marginLeft: 10, fontSize: '0.7rem', fontWeight: 700,
                  background: '#fff', color: 'var(--accent-dark)',
                  padding: '2px 8px', borderRadius: 4,
                  textTransform: 'uppercase', letterSpacing: '0.05em',
                  verticalAlign: 'middle',
                }}>Heute</span>
              </span>
            </div>

            <div>
              {todayPlan.meals.map((meal, i) => {
                const soldOut = meal.available === false
                return (
                  <div key={i} style={{
                    display: 'flex', justifyContent: 'space-between', gap: 16,
                    padding: '12px 20px',
                    borderBottom: i < todayPlan.meals.length - 1 ? '1px solid var(--border)' : 'none',
                    textDecoration: soldOut ? 'line-through' : undefined,
                    opacity: soldOut ? 0.7 : undefined,
                  }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        <span style={{ color: 'var(--accent-dark)', marginRight: 8 }}>{ROMAN[i] ?? i + 1}.</span>
                        {meal.name}
                        {soldOut ? (
                          <span style={{ textDecoration: 'none', marginLeft: 8, fontSize: '0.85rem', color: 'var(--muted)' }}>
                            Ausverkauft
                          </span>
                        ) : null}
                      </div>
                      {meal.desc && (
                        <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginTop: 2 }}>
                          {meal.desc}
                        </div>
                      )}
                    </div>
                    <div style={{
                      fontWeight: 700, whiteSpace: 'nowrap',
                      color: 'var(--accent-dark)', fontSize: '1.02rem',
                    }}>
                      {formatPrice(meal.price)}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="info-box">
            <p style={{ margin: 0, fontSize: '0.95rem', lineHeight: 1.7, color: 'var(--muted)' }}>
              Für heute ist noch kein Mittagstisch freigeschaltet. Bitte gleich nochmal schauen
              oder an der Kasse fragen.
            </p>
          </div>
        )}
      </div>

      <p className="info-box" style={{ marginTop: 24, fontSize: '0.9rem' }}>
        Fragen zum Tagesangebot? Einfach anrufen:{' '}
        <a href={`tel:${site.phoneRaw}`} style={{ fontWeight: 700 }}>{site.phone}</a>
      </p>
    </div>
  )
}
