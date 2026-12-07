// One menu per shop (China Spice Group, Dec 2026), shared by the Categories,
// Delivery Zones and Articles pages.
//
// An outlet with `shopMenus: true` holds the menus of several brands, and each
// shop (delivery zone) shows its own part of it:
//   - a zone carries its brand (`brandKey`, e.g. chopsticks);
//   - a category names the shops it is shown in (`shopZoneIds`);
//   - the Winmax import is switched off (the backend answers 409).
// The pages show and send these ONLY for such an outlet: every other outlet's
// screens and requests stay exactly as they were. The outlet is the one picked
// in the top navbar — its admin document from GET /outlets, which carries
// `shopMenus` when set (servicesStore.restDetails, else the same id in
// servicesStore.items, as useEshopOutlet reads it) — so knowing it costs no
// request.
import { computed } from 'vue'
import axios from 'axios'
import { useServiceStore } from '@/stores/services'

/** A shop's brand (deliveryZone.brandKey: 1 to 32 of a-z 0-9 _ - on the backend). */
export const SHOP_BRANDS = [
  { text: 'Chopsticks', value: 'chopsticks' },
  { text: 'China Spice', value: 'chinaspice' },
  { text: 'Sushi Japan', value: 'sushijapan' },
  { text: 'To Anamma', value: 'anamma' },
]

/**
 * The "None" choice of a Brand select (a zone without a brand). Never sent:
 * None is no key, or null. Upper case on purpose: the backend stores only
 * a-z 0-9 _ -, so no zone's brandKey can ever equal it ('none' could be one).
 */
export const NO_BRAND = 'NONE'

/** A Brand select's choices: None, the brands, and a stored key the list does not know (shown as stored). */
export const brandOptions = (stored?: unknown): { text: string; value: string }[] => {
  const options = [{ text: 'None', value: NO_BRAND }, ...SHOP_BRANDS]
  if (typeof stored === 'string' && stored && !options.some((o) => o.value === stored)) {
    options.push({ text: stored, value: stored })
  }
  return options
}

/** A brand key's label: '' for none; a key the list does not know shows as stored. */
export const brandLabel = (key: unknown): string => {
  if (typeof key !== 'string' || !key) return ''
  return SHOP_BRANDS.find((b) => b.value === key)?.text || key
}

/** A shop's name: the zone's name, or '(no name)' for a zone saved without one. */
export const shopName = (zone: any): string => String(zone?.name ?? '').trim() || '(no name)'

/** A shop as a Shops select lists it: the zone's name, plus its brand when it has one. */
export const shopLabel = (zone: any): string => {
  const name = shopName(zone)
  const brand = brandLabel(zone?.brandKey)
  return brand ? `${name} (${brand})` : name
}

/** Where the Categories page is with the outlet's shops (fetchShopZones). */
export type ShopZonesStatus = 'loading' | 'ready' | 'failed'

/**
 * The text of a category's shop id that is not among the loaded shops: '…'
 * while they load, 'Unknown shop' once loaded (a zone since deleted: remove it
 * in the category form), 'Shops not loaded' when their request failed.
 */
export const missingShopText = (status: ShopZonesStatus): string => {
  if (status === 'ready') return 'Unknown shop'
  return status === 'failed' ? 'Shops not loaded' : '…'
}

/**
 * The outlet's shops (its delivery zones), with the request the panel already
 * uses for them (GET /deliveryZones/:outletId, as on the Articles and Delivery
 * Zones pages), in service zone order. [] when it has none: the backend
 * answers 404 then.
 */
export const fetchShopZones = async (outletId: string): Promise<any[]> => {
  try {
    const response = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/deliveryZones/${outletId}`)
    const zones: any[] = Array.isArray(response.data?.data) ? response.data.data : []
    return zones.sort((a, b) => Number(a.serviceZoneId) - Number(b.serviceZoneId))
  } catch (error: any) {
    if (error?.response?.status === 404) return []
    throw error
  }
}

export function useShopMenus() {
  const servicesStore = useServiceStore()

  /** The selected outlet's document, or null while the navbar is still loading it. */
  const outlet = computed<any>(() => {
    const id = String(servicesStore.selectedRest || '')
    if (!id) return null
    const details: any = servicesStore.restDetails
    if (details && !Array.isArray(details) && typeof details === 'object' && details._id === id) return details
    const items: any[] = Array.isArray(servicesStore.items) ? servicesStore.items : []
    return items.find((o) => o?._id === id) || null
  })

  /** One menu per shop: a literal true only, as the backend reads it. */
  const shopMenus = computed(() => outlet.value?.shopMenus === true)

  return { shopMenus }
}
