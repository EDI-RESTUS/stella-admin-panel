import axios from 'axios'

// A Wallee link (zone mapping) belongs to its payment method only through the payment type: a kiosk card payment
// finds its terminal by outlet + the method's paymentTypeId (+ zone). So a link must carry its method's current type,
// and when a method's type changes, its links have to move with it.

export type OutletMethod = { _id: string; name: string; paymentTypeId?: string | number; paymentGateway?: string }
export type LinkMoveResult = { moved: number; failed: number; keptFor?: string }

export const normType = (v: unknown) => String(v ?? '').trim()
const idOf = (v: any): string => String((v && typeof v === 'object' ? v._id : v) ?? '')

/** The outlet's live payment methods (GET /payments leaves out deleted ones). */
export async function fetchOutletMethods(baseUrl: string, outletId: string): Promise<OutletMethod[]> {
  const res = await axios.get(`${baseUrl}/payments`, { params: { outletId } })
  return res.data?.data || []
}

/** The live method, other than methodId, that uses this payment type, if any. */
export function otherMethodWithType(methods: OutletMethod[], type: unknown, methodId?: string) {
  const t = normType(type)
  return methods.find((m) => normType(m.paymentTypeId) === t && String(m._id) !== String(methodId || ''))
}

export type LinkKind = 'this' | 'other' | 'pending' | 'none' | 'unknown'

/**
 * Whose type a link has, for the Configure Wallee window of the payment method methodId (thisType = the type in its
 * form): this payment's; another live method's (the link keeps its type); the type this payment is saved with, when
 * its form has an unsaved type change (Update moves the link); or no live method's (card payments can't use it).
 * methods = null when the list could not be loaded.
 */
export function classifyLink(
  linkType: unknown,
  thisType: unknown,
  methods: OutletMethod[] | null,
  methodId?: string,
): { kind: LinkKind; name?: string } {
  const type = normType(linkType)
  if (type === normType(thisType)) return { kind: 'this' }
  if (!methods) return { kind: 'unknown' }
  const other = otherMethodWithType(methods, type, methodId)
  if (other) return { kind: 'other', name: other.name }
  const self = methods.find((m) => String(m._id) === String(methodId || ''))
  if (self && normType(self.paymentTypeId) === type) return { kind: 'pending' }
  return { kind: 'none' }
}

/**
 * Saves a change to a link (PUT, the only update route the backend has for links). The backend keeps one link per
 * outlet, zone, payment type and terminal, deleted links included: when the change would make a second one, the
 * existing one is kept instead. It is saved with these values and switched on again, and this link is deleted.
 */
export async function saveWalleeLink(
  baseUrl: string,
  outletId: string,
  link: any,
  update: { deliveryZoneId?: string | null; walleeTerminalId?: string; priority?: number; paymentTypeId?: string },
): Promise<'saved' | 'merged'> {
  try {
    await axios.put(`${baseUrl}/wallee/zone-mappings/${link._id}`, update)
    return 'saved'
  } catch (e: any) {
    if (!/E11000/.test(String(e?.response?.data?.message || ''))) throw e
    await axios.post(`${baseUrl}/wallee/zone-mappings`, {
      outletId,
      deliveryZoneId: update.deliveryZoneId !== undefined ? update.deliveryZoneId : idOf(link.deliveryZoneId) || null,
      paymentTypeId: update.paymentTypeId ?? normType(link.paymentTypeId),
      walleeTerminalId: update.walleeTerminalId ?? idOf(link.walleeTerminalId),
      priority: update.priority ?? link.priority ?? 1,
    })
    await axios.delete(`${baseUrl}/wallee/zone-mappings/${link._id}`)
    return 'merged'
  }
}

/**
 * After a payment method's type changed from fromType to toType: moves the outlet's Wallee links of fromType to
 * toType. They stay as they are when another live method still uses fromType, because then they are that method's.
 */
export async function moveWalleeLinksToType(opts: {
  baseUrl: string
  outletId: string
  methodId?: string
  fromType: unknown
  toType: unknown
}): Promise<LinkMoveResult> {
  const from = normType(opts.fromType)
  const to = normType(opts.toType)
  const result: LinkMoveResult = { moved: 0, failed: 0 }
  if (!from || !to || from === to) return result

  const other = otherMethodWithType(await fetchOutletMethods(opts.baseUrl, opts.outletId), from, opts.methodId)
  if (other) return { ...result, keptFor: other.name }

  const res = await axios.get(`${opts.baseUrl}/wallee/zone-mappings`, { params: { outletId: opts.outletId } })
  const links: any[] = (res.data?.data || []).filter((l: any) => normType(l.paymentTypeId) === from)
  for (const link of links) {
    try {
      await saveWalleeLink(opts.baseUrl, opts.outletId, link, { paymentTypeId: to })
      result.moved++
    } catch {
      result.failed++
    }
  }
  return result
}

/** The toasts that report a move (none when the method had no links). */
export function linkMoveMessages(r: LinkMoveResult, fromType: unknown, toType: unknown) {
  const from = normType(fromType)
  const to = normType(toType)
  const out: { message: string; color: string }[] = []
  if (r.keptFor)
    out.push({
      message: `Wallee links of type ${from} were left as they are: "${r.keptFor}" still uses type ${from}.`,
      color: 'warning',
    })
  if (r.moved)
    out.push({ message: `Moved ${r.moved} Wallee link(s) from type ${from} to type ${to}.`, color: 'success' })
  if (r.failed)
    out.push({
      message: `${r.failed} Wallee link(s) could not be moved to type ${to}. Open Configure Wallee to check them.`,
      color: 'warning',
    })
  return out
}

/** For the payment windows: moves a WalleePOS method's links after its type changed, and reports it. */
export async function followWalleeLinks(opts: {
  baseUrl: string
  outletId: string
  methodId?: string
  gateway?: string
  fromType: unknown
  toType: unknown
  toast: (o: { message: string; color: string }) => void
}) {
  if (opts.gateway !== 'WalleePOS') return
  const from = normType(opts.fromType)
  const to = normType(opts.toType)
  if (!from || !to || from === to) return
  try {
    const r = await moveWalleeLinksToType(opts)
    linkMoveMessages(r, from, to).forEach((m) => opts.toast(m))
  } catch {
    opts.toast({
      message: `Payment saved, but its Wallee links could not be moved from type ${from} to type ${to}. Open Configure Wallee to check them.`,
      color: 'warning',
    })
  }
}
