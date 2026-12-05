/**
 * Rotating dish photos on kiosk attract screen.
 * Use padded /kiosk-attract composites (not raw menu cutouts) so plates
 * stay fully readable at fullscreen without heavy crop/zoom.
 *
 * CSS must use object-fit: contain (not cover) — cover undoes the padding
 * and re-zooms dishes into pixelation on the kiosk.
 */
const ATTRACT_ASSET_VERSION = '20261128b'

const ATTRACT_PHOTO_PATHS = [
  '/kiosk-attract/110-gyrosteller.jpg',
  '/kiosk-attract/312-adana.jpg',
  '/kiosk-attract/404-falafelteller.jpg',
  '/kiosk-attract/51-chickenburger.jpg',
  '/kiosk-attract/455-chiliburger.jpg',
  '/kiosk-attract/5-schnitzel.jpg',
  '/kiosk-attract/117-schnitzel.jpg',
  '/kiosk-attract/666-grillplatter.jpg',
  '/kiosk-attract/111-ganzhaehnchen.jpg',
] as const

export function kioskAttractPhotoUrl(path: string): string {
  return `${path}?v=${ATTRACT_ASSET_VERSION}`
}

export const kioskAttractPhotos = ATTRACT_PHOTO_PATHS.map(kioskAttractPhotoUrl)

export const KIOSK_ATTRACT_SLIDE_MS = 8_000
