'use client'
import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import Image from 'next/image'
import type { MenuCategory, MenuItem } from '@/lib/menu-data'
import { menuItemShowsNumber } from '@/lib/menu-data'
import { getItemGalleryImages, getItemImage, itemHasPhoto } from '@/lib/menu-images'
import { getCutoutPhotoStyle, isCutoutPhoto } from '@/lib/menu-item-photos'
import {
  VEGGIE_TAB,
  NACHTISCH_TAB,
  MITTAGSTISCH_TAB,
  getMenuTabOrder,
  categoryLabel,
  formatItemPrice,
  isNachtischTab,
  isMittagstischTab,
  isVeggieItem,
  sortVeggieEntries,
  itemAltText,
  itemLabel,
  t,
  translateTag,
  type Locale,
  type MenuTab,
} from '@/lib/menu-i18n'
import type { LunchDay } from '@/lib/mittagstisch-data'
import { resolveItemAllergens, saladHasDressingNote } from '@/lib/allergen-info'
import { formatAdditiveCodes, resolveItemAdditiveCodes } from '@/lib/additive-info'
import MenuAdditiveLegend from '@/components/MenuAdditiveLegend'
import MittagstischWeekView from '@/components/MittagstischWeekView'
import { useMenuLocale } from '@/components/MenuLocaleContext'
import { site } from '@/lib/site'
import { itemMatchesSearch } from '@/lib/menu-search'
import { KIOSK_RESET_EVENT } from '@/lib/kiosk-session'
import { useKioskIdleReset } from '@/hooks/useKioskIdleReset'

type MenuMode = 'website' | 'kiosk'

function cutoutFrameStyle(src: string, itemId?: string): React.CSSProperties | undefined {
  if (!isCutoutPhoto(src)) return undefined
  const { scale, shiftX, shiftY } = getCutoutPhotoStyle(src, itemId)
  return {
    '--cutout-scale': scale,
    '--cutout-shift-x': shiftX,
    '--cutout-shift-y': shiftY,
  } as React.CSSProperties
}

/** Vercel's image optimizer caches old /essen/ transforms; serve dish PNGs directly. */
function dishPhotoUnoptimized(src: string): boolean {
  if (!src || src.startsWith('/placeholders/')) return false
  return src.includes('/essen/') || src.includes('.blob.vercel-storage.com')
}

type MenuEmbedProps = {
  menuCategories: MenuCategory[]
  mode?: MenuMode
  showSearch?: boolean
  showAllCategories?: boolean
  /** Same week plan as /mittagstisch — enables the Mittagstisch tab when set. */
  weekPlan?: { week: LunchDay[]; live: boolean }
}

type CartLine = { id: string; name: string; price: number; qty: number }
type DetailSelection = { item: MenuItem; cat: MenuCategory }
type DisplayEntry = { item: MenuItem; cat: MenuCategory }

const fmt = (n: number) => n.toFixed(2).replace('.', ',') + ' €'
/** Kiosk estimate cart auto-clears after this idle period so the next guest starts fresh. */
const KIOSK_CART_IDLE_MS = 3 * 60 * 1000

function displayPrice(item: MenuItem, locale: Locale): string {
  const tbd = formatItemPrice(item, locale)
  if (tbd) return tbd
  return fmt(item.price)
}

export default function MenuEmbed({
  menuCategories,
  mode = 'website',
  showSearch = true,
  showAllCategories = false,
  weekPlan,
}: MenuEmbedProps) {
  const isKiosk = mode === 'kiosk'
  const { locale } = useMenuLocale()
  // Always show the tab when the kiosk/menu wired weekPlan — never hide it
  // just because today’s board is still empty (owner not published yet).
  const includeMittagstisch = weekPlan != null
  const tabOrder = useMemo(
    () => getMenuTabOrder(menuCategories, { includeMittagstisch }),
    [menuCategories, includeMittagstisch],
  )
  const [activeTab, setActiveTab] = useState<MenuTab>(() => menuCategories[0]?.slug ?? tabOrder[0])
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [flash, setFlash] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<DetailSelection | null>(null)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const defaultTab = tabOrder[0] ?? menuCategories[0]?.slug ?? 'klassiker'

  const clearCart = useCallback(() => {
    setCart([])
    setOpen(false)
  }, [])

  const bumpKioskIdle = useCallback(() => {
    if (!isKiosk) return
    if (idleTimer.current) clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(() => {
      setCart([])
      setOpen(false)
    }, KIOSK_CART_IDLE_MS)
  }, [isKiosk])

  const resetKioskView = useCallback(() => {
    setSearch('')
    setActiveTab(defaultTab)
    setDetail(null)
    setOpen(false)
    setFlash(null)
    setCart([])
    if (flashTimer.current) clearTimeout(flashTimer.current)
    if (idleTimer.current) clearTimeout(idleTimer.current)
    if (searchInputRef.current) searchInputRef.current.blur()
    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
    const shell = document.querySelector('.kiosk-shell')
    if (shell instanceof HTMLElement) shell.scrollTop = 0
  }, [defaultTab])

  useEffect(() => {
    if (!isKiosk) return
    const onReset = () => resetKioskView()
    window.addEventListener(KIOSK_RESET_EVENT, onReset)
    return () => window.removeEventListener(KIOSK_RESET_EVENT, onReset)
  }, [isKiosk, resetKioskView])

  useKioskIdleReset(isKiosk, resetKioskView)

  const veggieEntries = useMemo<DisplayEntry[]>(() => {
    const seen = new Set<string>()
    const entries: DisplayEntry[] = []
    for (const cat of menuCategories) {
      for (const item of cat.items) {
        if (isVeggieItem(item) && !seen.has(item.id)) {
          seen.add(item.id)
          entries.push({ item, cat })
        }
      }
    }
    return sortVeggieEntries(entries)
  }, [menuCategories])

  useEffect(() => {
    if (!detail) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [detail])

  useEffect(() => {
    if (!isKiosk) return
    if (cart.length === 0) {
      if (idleTimer.current) clearTimeout(idleTimer.current)
      idleTimer.current = null
      return
    }
    bumpKioskIdle()
    const onActivity = () => bumpKioskIdle()
    window.addEventListener('pointerdown', onActivity)
    window.addEventListener('keydown', onActivity)
    return () => {
      window.removeEventListener('pointerdown', onActivity)
      window.removeEventListener('keydown', onActivity)
    }
  }, [isKiosk, cart.length, bumpKioskIdle])

  useEffect(() => {
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current)
      if (flashTimer.current) clearTimeout(flashTimer.current)
    }
  }, [])

  const displayGroups = useMemo(() => {
    const q = search.trim()

    if (q) {
      return menuCategories
        .map(cat => ({
          heading: categoryLabel(cat.name, locale),
          items: cat.items
            .filter(i => itemMatchesSearch(i, q, locale))
            .map(item => ({ item, cat })),
        }))
        .filter(g => g.items.length > 0)
    }

    if (showAllCategories) {
      return menuCategories.map(cat => ({
        heading: categoryLabel(cat.name, locale),
        items: cat.items.map(item => ({ item, cat })),
      }))
    }

    if (activeTab === VEGGIE_TAB) {
      return [{
        heading: categoryLabel('Veggie', locale),
        items: veggieEntries,
      }]
    }

    if (isMittagstischTab(activeTab) || activeTab === NACHTISCH_TAB) {
      return []
    }

    if (activeTab === 'nachtisch') {
      const cat = menuCategories.find(c => c.slug === 'nachtisch')
      if (!cat) return []
      return [{
        heading: undefined,
        items: cat.items.map(item => ({ item, cat })),
      }]
    }

    const cat = menuCategories.find(c => c.slug === activeTab)
    if (!cat) return []
    return [{
      heading: undefined,
      items: cat.items.map(item => ({ item, cat })),
    }]
  }, [search, showAllCategories, activeTab, locale, veggieEntries, menuCategories])

  function addItem(item: MenuItem) {
    if (item.priceTbd) return
    const label = itemLabel(item, locale)
    setCart(prev => {
      const found = prev.find(l => l.id === item.id)
      if (found) {
        return prev.map(l => l.id === item.id ? { ...l, qty: l.qty + 1 } : l)
      }
      return [...prev, { id: item.id, name: label.name, price: item.price, qty: 1 }]
    })
    setFlash(item.id)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(null), 600)
    if (isKiosk) bumpKioskIdle()
  }

  function changeQty(id: string, delta: number) {
    setCart(prev =>
      prev
        .map(l => l.id === id ? { ...l, qty: l.qty + delta } : l)
        .filter(l => l.qty > 0)
    )
    if (isKiosk) bumpKioskIdle()
  }

  function removeItem(id: string) {
    setCart(prev => prev.filter(l => l.id !== id))
    if (isKiosk) bumpKioskIdle()
  }

  const count = cart.reduce((s, l) => s + l.qty, 0)
  const total = cart.reduce((s, l) => s + l.qty * l.price, 0)
  const empty = cart.length === 0

  function altFor(item: MenuItem, cat: MenuCategory) {
    if (locale === 'en') return itemAltText(item, locale)
    return item.imageAlt || (item.desc ? `${item.name} – ${item.desc}` : item.name)
  }

  return (
    <div className={`menu-layout${isKiosk ? ' menu-layout--kiosk' : ''}`}>
      <div className="menu-main">
        {!isKiosk && (
          <p className="menu-hint menu-hint--order">
            {locale === 'en'
              ? 'Tap a dish for details and to add to your order.'
              : 'Tippen Sie auf ein Gericht für Details und zur Bestellung.'}
          </p>
        )}
        <p className="menu-hint menu-hint--meta">
          {locale === 'en' ? t(locale, 'metaHint') : 'Alle Preise inkl. MwSt. · Halal-zertifiziert'}
        </p>

        {showSearch && (
          <div className="menu-search menu-search--sticky">
            <input
              ref={isKiosk ? searchInputRef : undefined}
              type="text"
              placeholder={
                isKiosk || locale === 'en'
                  ? t(locale, 'searchPlaceholder')
                  : 'Gericht suchen...'
              }
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="menu-search-input"
            />
          </div>
        )}

        {!search.trim() && !showAllCategories && (
          <div className="menu-category-tabs">
            <div className="menu-category-tabs-inner">
              {tabOrder.map(tab => {
                  if (tab === MITTAGSTISCH_TAB) {
                    return (
                      <button
                        key={tab}
                        type="button"
                        className={`menu-category-tab menu-category-tab--mittagstisch${isMittagstischTab(activeTab) ? ' menu-category-tab--active' : ''}`}
                        onClick={() => setActiveTab(MITTAGSTISCH_TAB)}
                      >
                        {t(locale, 'mittagstischTab')}
                      </button>
                    )
                  }
                  if (tab === VEGGIE_TAB) {
                    if (veggieEntries.length === 0) return null
                    return (
                      <button
                        key={tab}
                        type="button"
                        className={`menu-category-tab menu-category-tab--veggie${activeTab === VEGGIE_TAB ? ' menu-category-tab--active' : ''}`}
                        onClick={() => setActiveTab(VEGGIE_TAB)}
                      >
                        {t(locale, 'veggieTab')}
                      </button>
                    )
                  }
                  if (tab === NACHTISCH_TAB || tab === 'nachtisch') {
                    const nachtischCat = menuCategories.find(c => c.slug === 'nachtisch')
                    const label = nachtischCat
                      ? categoryLabel(nachtischCat.name, locale)
                      : t(locale, 'nachtischTab')
                    return (
                      <button
                        key={tab}
                        type="button"
                        className={`menu-category-tab menu-category-tab--nachtisch${isNachtischTab(activeTab) ? ' menu-category-tab--active' : ''}`}
                        onClick={() => setActiveTab(tab)}
                      >
                        {label}
                      </button>
                    )
                  }
                  const cat = menuCategories.find(c => c.slug === tab)
                  if (!cat) return null
                  return (
                    <button
                      key={tab}
                      type="button"
                      className={`menu-category-tab${activeTab === tab ? ' menu-category-tab--active' : ''}`}
                      onClick={() => setActiveTab(tab)}
                    >
                      {categoryLabel(cat.name, locale)}
                    </button>
                  )
              })}
            </div>
          </div>
        )}

        <div>
          {isMittagstischTab(activeTab) && !search.trim() && !showAllCategories && weekPlan && (
            <MittagstischWeekView
              week={weekPlan.week}
              locale={locale}
              compact={isKiosk}
            />
          )}

          {isNachtischTab(activeTab) && !search.trim() && !showAllCategories && (
            <NachtischPanel locale={locale} showHardcodedItems={activeTab === NACHTISCH_TAB} />
          )}

          {displayGroups.map(group => (
            <div key={group.heading ?? 'single'} className={group.heading ? 'menu-category-block' : undefined}>
              {group.heading && (
                <h3 className="menu-category-heading">{group.heading}</h3>
              )}
              <div className="menu-item-grid">
                {(() => {
                  const fillMissingInGroup = group.items.some(({ item }) => itemHasPhoto(item))
                  return group.items.map(({ item, cat }) => {
                  const imageOpts = {
                    fillMissingInGroup: fillMissingInGroup && !item.compactCard,
                  }
                  const imageSrc = getItemImage(item, cat, imageOpts)
                  const hasImageArea = imageSrc != null
                  const cutout = imageSrc ? isCutoutPhoto(imageSrc) : false
                  const alt = altFor(item, cat)
                  const label = itemLabel(item, locale)
                  const allergens = resolveItemAllergens(item, cat)
                  const additiveCodes = formatAdditiveCodes(resolveItemAdditiveCodes(item))
                  const dressingNote = saladHasDressingNote(item, cat)
                  return (
                    <button
                      key={`${cat.slug}-${item.id}`}
                      type="button"
                      className={`menu-item${hasImageArea ? ' menu-item--with-image' : ''}${item.compactCard ? ' menu-item--compact' : ''}`}
                      data-flash={flash === item.id}
                      onClick={() => setDetail({ item, cat })}
                      aria-label={`${alt} – ${t(locale, 'detailsLabel')}`}
                    >
                      {hasImageArea && (
                        <div
                          className={`menu-item-image${cutout ? ' menu-item-image--cutout' : ''}`}
                          style={cutout ? cutoutFrameStyle(imageSrc!, item.id) : undefined}
                        >
                          <Image
                            key={imageSrc}
                            src={imageSrc!}
                            alt={alt}
                            width={400}
                            height={300}
                            sizes="(max-width: 600px) 100vw, 280px"
                            unoptimized={dishPhotoUnoptimized(imageSrc!)}
                          />
                        </div>
                      )}
                      <div className="menu-item-body">
                        <div className="menu-item-meta">
                          {menuItemShowsNumber(item.id) && (
                            <span className="menu-item-id">#{item.id}</span>
                          )}
                          {item.badge && <span className="menu-item-badge">{item.badge}</span>}
                        </div>
                        <div className="menu-item-name">{label.name}</div>
                        {label.desc && (
                          <div className="menu-item-desc">{label.desc}</div>
                        )}
                        {allergens.length > 0 && (
                          <div className="menu-item-tags">
                            {allergens.map(tag => (
                              <span key={tag} className="menu-item-tag">
                                {translateTag(tag, locale)}
                              </span>
                            ))}
                          </div>
                        )}
                        {dressingNote && (
                          <p className="menu-item-note">{t(locale, 'dressingNote')}</p>
                        )}
                        {additiveCodes && (
                          <p className="menu-item-additives">
                            {t(locale, 'additivesLabel')}: {additiveCodes}
                          </p>
                        )}
                        <div className="menu-item-footer">
                          <span className={`menu-item-price${item.priceTbd ? ' menu-item-price--tbd' : ''}`}>
                            {displayPrice(item, locale)}
                          </span>
                        </div>
                      </div>
                    </button>
                  )
                })
                })()}
              </div>
            </div>
          ))}

          {search && displayGroups.length === 0 && !isNachtischTab(activeTab) && (
            <div className="menu-empty-search">
              {locale === 'en' ? t(locale, 'emptySearch') : 'Kein Gericht gefunden für'} &quot;{search}&quot;
            </div>
          )}
        </div>

        <MenuAdditiveLegend locale={locale} />
        <p className="menu-hint menu-hint--meta menu-hint--footer">
          {t(locale, 'footerPriceNote')}
        </p>
        <p className="menu-hint menu-hint--meta menu-hint--footer">
          {t(locale, 'footerImageNote')}
        </p>
      </div>

      <aside className="menu-cart" data-empty={empty} data-open={open} data-kiosk={isKiosk || undefined}>
        <div className="menu-cart-inner">
          <button
            type="button"
            className="menu-cart-bar"
            onClick={() => {
              setOpen(o => !o)
              if (isKiosk) bumpKioskIdle()
            }}
            aria-expanded={open}
          >
            <span>
              {count}{' '}
              {count === 1 ? t(locale, 'cartItemSingular') : t(locale, 'cartItemPlural')}
              {' · '}
              {fmt(total)}
            </span>
            <span aria-hidden="true">{open ? '▾' : '▴'}</span>
          </button>

          <div className="menu-cart-body">
            <div className="menu-cart-header">
              <strong>{isKiosk ? t(locale, 'cartTitleEstimate') : t(locale, 'cartTitle')}</strong>
              {!empty && (
                <button
                  type="button"
                  className="menu-cart-clear"
                  onClick={clearCart}
                >
                  {t(locale, 'cartClear')}
                </button>
              )}
            </div>

            {empty ? (
              <p className="menu-cart-empty">
                {t(locale, 'cartEmpty')}
                <br />
                {t(locale, 'cartEmptyHint')}
              </p>
            ) : (
              <>
                <div className="menu-cart-lines">
                  {cart.map(line => (
                    <div key={line.id} className="menu-cart-line">
                      <div className="menu-cart-line-info">
                        <div className="menu-cart-line-name">{line.name}</div>
                        <div className="menu-cart-line-price">{fmt(line.price)}</div>
                      </div>
                      <div className="menu-cart-line-qty">
                        <button type="button" onClick={() => changeQty(line.id, -1)} style={qtyBtn} aria-label="−">−</button>
                        <span>{line.qty}</span>
                        <button type="button" onClick={() => changeQty(line.id, +1)} style={qtyBtn} aria-label="+">+</button>
                      </div>
                      <button
                        type="button"
                        className="menu-cart-line-remove"
                        onClick={() => removeItem(line.id)}
                        aria-label="×"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <div className="menu-cart-total">
                  <span>{t(locale, 'cartTotal')}</span>
                  <span>{fmt(total)}</span>
                </div>

                <div className="menu-cart-actions">
                  {!isKiosk && (
                    <>
                      <a href={`tel:${site.phoneRaw}`} className="btn btn-primary">
                        Vorbestellen &amp; Abholen
                      </a>
                      <a
                        href={site.maps}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary"
                      >
                        Vor Ort bestellen
                      </a>
                    </>
                  )}
                  <p className="menu-cart-disclaimer">
                    {isKiosk ? t(locale, 'cartKioskDisclaimer') : t(locale, 'cartDisclaimer')}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </aside>

      {detail && (
        <ItemDetailModal
          item={detail.item}
          cat={detail.cat}
          isKiosk={isKiosk}
          locale={locale}
          onClose={() => setDetail(null)}
          onAdd={detail.item.priceTbd ? undefined : () => {
            addItem(detail.item)
            setDetail(null)
            setOpen(true)
          }}
        />
      )}
    </div>
  )
}

function ItemDetailModal({
  item,
  cat,
  isKiosk,
  locale,
  onClose,
  onAdd,
}: {
  item: MenuItem
  cat: MenuCategory
  isKiosk: boolean
  locale: Locale
  onClose: () => void
  onAdd?: () => void
}) {
  const gallery = getItemGalleryImages(item, cat)
  const [slide, setSlide] = useState(0)
  const imageSrc = gallery[slide] ?? gallery[0] ?? null
  const cutout = imageSrc ? isCutoutPhoto(imageSrc) : false
  const hasGallery = gallery.length > 1
  const label = itemLabel(item, locale)
  const alt = locale === 'en' ? itemAltText(item, locale) : (item.imageAlt || (item.desc ? `${item.name} – ${item.desc}` : item.name))
  const canAdd = Boolean(onAdd) && !item.priceTbd
  const allergens = resolveItemAllergens(item, cat)
  const additiveCodes = formatAdditiveCodes(resolveItemAdditiveCodes(item))
  const dressingNote = saladHasDressingNote(item, cat)

  useEffect(() => {
    setSlide(0)
  }, [item.id])

  return (
    <div
      className="menu-item-detail-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-detail-title"
      onClick={onClose}
    >
      <div className="menu-item-detail" onClick={e => e.stopPropagation()}>
        <button
          type="button"
          className="menu-item-detail-close"
          onClick={onClose}
          aria-label={t(locale, 'close')}
        >
          ×
        </button>

        {imageSrc && (
          <div
            className={`menu-item-detail-image${cutout ? ' menu-item-detail-image--cutout' : ''}${hasGallery ? ' menu-item-detail-image--gallery' : ''}`}
            style={cutout ? cutoutFrameStyle(imageSrc, item.id) : undefined}
          >
            <Image
              key={imageSrc}
              src={imageSrc}
              alt={alt}
              width={800}
              height={600}
              priority
              sizes="(max-width: 700px) 100vw, 560px"
              unoptimized={dishPhotoUnoptimized(imageSrc)}
            />
            {hasGallery && slide < gallery.length - 1 && (
              <button
                type="button"
                className="menu-item-detail-gallery-arrow menu-item-detail-gallery-arrow--next"
                onClick={() => setSlide(s => Math.min(gallery.length - 1, s + 1))}
                aria-label={locale === 'en' ? 'Next photo' : 'Nächstes Foto'}
              >
                ›
              </button>
            )}
            {hasGallery && slide > 0 && (
              <button
                type="button"
                className="menu-item-detail-gallery-arrow menu-item-detail-gallery-arrow--prev"
                onClick={() => setSlide(s => Math.max(0, s - 1))}
                aria-label={locale === 'en' ? 'Previous photo' : 'Vorheriges Foto'}
              >
                ‹
              </button>
            )}
          </div>
        )}

        <div className="menu-item-detail-content">
          <div className="menu-item-meta">
            {menuItemShowsNumber(item.id) && (
              <span className="menu-item-id">#{item.id}</span>
            )}
            {item.badge && <span className="menu-item-badge">{item.badge}</span>}
          </div>
          <h2 id="menu-detail-title" className="menu-item-detail-title">{label.name}</h2>
          {label.desc && <p className="menu-item-detail-desc">{label.desc}</p>}
          {allergens.length > 0 && (
            <div className="menu-item-tags">
              <span className="menu-item-tags-label">{t(locale, 'allergensLabel')}:</span>
              {allergens.map(tag => (
                <span key={tag} className="menu-item-tag">
                  {translateTag(tag, locale)}
                </span>
              ))}
            </div>
          )}
          {dressingNote && (
            <p className="menu-item-note">{t(locale, 'dressingNote')}</p>
          )}
          {additiveCodes && (
            <p className="menu-item-additives">
              {t(locale, 'additivesLabel')}: {additiveCodes}
            </p>
          )}
          <p className={`menu-item-detail-price${item.priceTbd ? ' menu-item-price--tbd' : ''}`}>
            {displayPrice(item, locale)}
          </p>
          {canAdd ? (
            <>
              {isKiosk && (
                <p className="menu-item-detail-kiosk-notice">
                  {t(locale, 'kioskDetailNotice')}
                </p>
              )}
              <button type="button" className="btn btn-primary menu-item-detail-add" onClick={onAdd}>
                {isKiosk ? t(locale, 'cartAddEstimate') : t(locale, 'cartAdd')}
              </button>
            </>
          ) : (
            <p className="menu-item-detail-kiosk-notice">
              {locale === 'en'
                ? 'Price not yet set – please ask at the counter.'
                : 'Preis noch nicht hinterlegt – bitte an der Kasse erfragen.'}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

const NACHTISCH_ITEMS = [
  {
    id: 'rote-gruetze',
    nameDe: 'Rote Grütze mit Vanillensauce',
    nameEn: 'Red berry compote with vanilla sauce',
    image: '/essen/rotegruetzemitvanillensauce-removebg-preview.png',
  },
] as const

function NachtischPanel({
  locale,
  showHardcodedItems = true,
}: {
  locale: Locale
  showHardcodedItems?: boolean
}) {
  return (
    <div className="menu-nachtisch-panel">
      <div className="menu-nachtisch-window">
        <p className="menu-nachtisch-lead">{t(locale, 'nachtischLead')}</p>
        <p className="menu-nachtisch-hint">{t(locale, 'nachtischHint')}</p>
      </div>

      {showHardcodedItems && (
        <div className="menu-nachtisch-grid">
          {NACHTISCH_ITEMS.map(item => {
            const name = locale === 'en' ? item.nameEn : item.nameDe
            return (
              <article key={item.id} className="menu-nachtisch-card">
                <div
                  className="menu-nachtisch-card-image menu-item-image menu-item-image--cutout"
                  style={cutoutFrameStyle(item.image, item.id)}
                >
                  <Image
                    src={item.image}
                    alt={name}
                    width={320}
                    height={240}
                    sizes="(max-width: 600px) 45vw, 200px"
                    unoptimized={dishPhotoUnoptimized(item.image)}
                  />
                </div>
                <p className="menu-nachtisch-card-name">{name}</p>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

const qtyBtn: React.CSSProperties = {
  width: 28, height: 28, borderRadius: 6,
  border: '1px solid var(--border-dark)',
  background: 'var(--surface)', color: 'var(--text)',
  fontSize: 15, fontWeight: 700, lineHeight: 1,
  cursor: 'pointer', fontFamily: 'inherit',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  minWidth: 28, minHeight: 28,
}
