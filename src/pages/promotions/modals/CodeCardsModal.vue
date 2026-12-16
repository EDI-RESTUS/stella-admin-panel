<script setup lang="ts">
// Code cards download (George, 10 Dec 2026, POW): an A4 PDF, 10 cards per page,
// each card = the outlet's logo, one code, the item name. The item name is
// picked here (prefilled with the promotion's first selected item, editable).
// The code prints as a QR code (with the code beside it) or, George 10 Dec 2026
// ("in the pdf instead of the code give the barcode"), as a barcode alone.
//
// Label printer (George, 11 Dec 2026: "allow me to set a printer ip so i can
// print on it. usually a lebel printer ... label by label, give me the option to
// define the size of the label"): our server sends one label per code (logo,
// barcode, item name) to the printer's IP in TSPL. The printer settings are
// kept in this browser, per outlet.
//
// A5 voucher and receipt slip (George, 16 Dec 2026, POW, with the designs "A5
// voucher" and "POS receipt slip, 80mm": "FOR POW TOO WE NEED TO PRINT THE
// PROMOTIONS WITH THIS OPTIONS"): one gift voucher per code. His choices: the QR
// code holds the promotion code itself, as on the cards (nothing online); the A5
// voucher is a PDF; the slip is an 80 mm wide PDF or goes straight to a receipt
// printer's IP (our server sends it, ESC/POS), chosen here. On the printer they
// go out a few at a time, so a print can be stopped, and goes on where it
// stopped (out of paper, say). The shop name, the footer texts, the store name and the receipt printer are kept in this browser,
// per outlet, apart from the label printer's settings; the gift's name, the SKU
// and the message belong to the promotion being printed, so they are not kept.
import { ref, watch, computed } from 'vue'
import { useToast } from 'vuestic-ui'
import {
  getPromotionCodeCardsInfo,
  downloadPromotionCodeCards,
  previewPromotionCodeLabel,
  printPromotionCodeLabels,
  downloadPromotionVoucher,
  previewPromotionSlip,
  printPromotionSlips,
} from '../services/promotionService'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  promotion: { type: Object, default: () => ({}) },
})
const emits = defineEmits(['update:modelValue'])
const { init } = useToast()

const MAX_ITEM_NAME = 80
const MAX_PRINT_LABELS = 1000
// Longest texts the backend takes on a voucher or slip
const MAX_SKU = 40
const MAX_MESSAGE = 120
const MAX_BRAND = 40
const MAX_TAGLINE = 40
const MAX_WEBSITE = 60
const MAX_STORE = 40

const loading = ref(false)
const downloading = ref(false)
const loadError = ref('')
const info = ref<any>(null)
const pickedItem = ref('')
const itemName = ref('')
const unusedOnly = ref(true)
const codeStyle = ref<'qr' | 'barcode'>('barcode')
const codeStyleOptions = [
  { text: 'QR code + code', value: 'qr' },
  { text: 'Barcode only', value: 'barcode' },
]

// PDF or label printer, or a gift voucher: an A5 page or a receipt slip
const output = ref<'pdf' | 'labels' | 'voucher' | 'slip'>('pdf')
const outputOptions = [
  { label: 'PDF (A4 sheets)', value: 'pdf' },
  { label: 'Label printer', value: 'labels' },
  { label: 'A5 voucher', value: 'voucher' },
  { label: 'Receipt slip (80 mm)', value: 'slip' },
]

// Label printer settings, kept in this browser per outlet
const printer = ref({
  ip: '',
  port: 9100,
  widthMm: 50,
  heightMm: 30,
  gapMm: 2,
  dpi: 203,
  rotate: false,
  offsetMm: 0,
  offsetXMm: 0,
})
const dpiOptions = [
  { text: '203 dpi', value: 203 },
  { text: '300 dpi', value: 300 },
]
const storageKey = computed(() => `stella.labelPrinter.${props.promotion?.outletId || 'any'}`)
function loadPrinter() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey.value) || 'null')
    if (saved && typeof saved === 'object') printer.value = { ...printer.value, ...saved }
  } catch {
    /* keep the defaults */
  }
}
function savePrinter() {
  localStorage.setItem(storageKey.value, JSON.stringify(printer.value))
}

const printing = ref(false)
const preview = ref<{ image: string; moduleMm: number; warning?: string } | null>(null)
const previewError = ref('')
const previewLoading = ref(false)
let previewTimer: ReturnType<typeof setTimeout> | undefined
let previewSeq = 0

const codesToPrint = computed(() => {
  if (!info.value) return 0
  return unusedOnly.value ? info.value.unusedCodes : info.value.totalCodes
})
const pages = computed(() => Math.ceil(codesToPrint.value / (info.value?.cardsPerPage || 10)))

// A5 voucher and receipt slip. The gift's name is itemName above, the SKU is the
// article code of the item picked.
const sku = ref('')
const message = ref('')

// The slip comes as a PDF or out of a receipt printer
const slipTarget = ref<'pdf' | 'printer'>('pdf')
const slipTargetOptions = [
  { label: 'PDF (80 mm wide)', value: 'pdf' },
  { label: 'Receipt printer', value: 'printer' },
]
const slipOnPrinter = computed(() => output.value === 'slip' && slipTarget.value === 'printer')

// Shop name, footer texts, store name and receipt printer, kept in this browser per outlet
const voucherPrint = ref({
  brand: '',
  tagline: '',
  website: '',
  store: '',
  receipt: { ip: '', port: 9100, widthDots: 576, cut: true },
})
const widthDotsOptions = [
  { text: '576 dots (80 mm paper, most printers)', value: 576 },
  { text: '512 dots', value: 512 },
]
const voucherPrintKey = computed(() => `stella.voucherPrint.${props.promotion?.outletId || 'any'}`)
function loadVoucherPrint() {
  let saved: any = {}
  try {
    saved = JSON.parse(localStorage.getItem(voucherPrintKey.value) || 'null') || {}
  } catch {
    /* keep the defaults */
  }
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  const receipt = saved.receipt || {}
  voucherPrint.value = {
    brand: text(saved.brand) || info.value?.outletName || '',
    tagline: text(saved.tagline),
    website: text(saved.website),
    store: text(saved.store),
    receipt: {
      ip: text(receipt.ip),
      port: Number(receipt.port) || 9100,
      widthDots: receipt.widthDots === 512 ? 512 : 576,
      cut: receipt.cut !== false,
    },
  }
}
function saveVoucherPrint() {
  try {
    localStorage.setItem(voucherPrintKey.value, JSON.stringify(voucherPrint.value))
  } catch {
    /* print without remembering */
  }
}

const slipPreview = ref<{ image: string; heightMm: number; warning?: string } | null>(null)
const slipPreviewError = ref('')
const slipPreviewLoading = ref(false)
let slipPreviewTimer: ReturnType<typeof setTimeout> | undefined
let slipPreviewSeq = 0

// An older backend sends no article codes and no limits
const skuOf = (name: string) => String(info.value?.items?.find((item: any) => item.name === name)?.code ?? '')
const maxVoucherPages = () => info.value?.maxVoucherPages || 1000
const maxSlips = () => info.value?.maxSlips || 400
const counted = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`

// The slips go out a few in each call: a receipt printer needs two to three seconds
// for each, and one long request would be cut off on the way. `slipRun` = the print
// going on; `slipRest` = where a print stopped half way goes on, kept until it is
// finished or another print starts.
const slipRun = ref<{ done: number; total: number } | null>(null)
const stopAsked = ref(false)
const slipRest = ref<{
  promotionId: string
  unusedOnly: boolean
  from: number
  done: number
  left: number
  lastCode: string
  confirms: string
  note: string
} | null>(null)
const restNow = () => {
  const rest = slipRest.value
  return rest && rest.promotionId === props.promotion?._id && rest.unusedOnly === unusedOnly.value ? rest : null
}

// VaInput keeps maxlength on its own box and not on the field inside it, so the
// typing limit of the voucher's texts is set on the field here.
const vMaxChars = {
  mounted: (el: HTMLElement, { value }: { value: number }) => {
    el.querySelector('input')?.setAttribute('maxlength', String(value))
  },
}

// Plain functions and not computed: in the Vue pinned here (3.5.8) a computed on a
// field of printer or voucherPrint can keep the old text once its part of the box was
// hidden and shown again (choose another output, come back, type).
const isIp = (text: unknown) => /^(\d{1,3})(\.\d{1,3}){3}$/.test(String(text || '').trim())
const ipValid = () => isIp(printer.value.ip)
const receiptIpValid = () => isIp(voucherPrint.value.receipt.ip)
const brandHint = () => `Printed in "…your free gift in any ${voucherPrint.value.brand.trim() || '<shop name>'} store."`
// The inputs stop typing at the limit, but an item's or the outlet's name can come
// in longer: say which text to shorten, instead of sending it to be refused.
const tooLong = () => {
  const prefilled: [string, string, number][] = [
    ['Gift name', itemName.value, MAX_ITEM_NAME],
    ['SKU', sku.value, MAX_SKU],
    ['Shop name', voucherPrint.value.brand, MAX_BRAND],
  ]
  const over = prefilled.find(([, text, max]) => text.trim().length > max)
  return over ? `${over[0]}: at most ${over[2]} characters.` : ''
}

watch(pickedItem, (v) => {
  if (v) itemName.value = v
  if (v) sku.value = skuOf(v)
})

watch(
  () => props.modelValue,
  async (open) => {
    if (!open || !props.promotion?._id) return
    loading.value = true
    loadError.value = ''
    info.value = null
    preview.value = null
    previewError.value = ''
    slipPreview.value = null
    slipPreviewError.value = ''
    slipPreviewLoading.value = false
    slipPreviewSeq++ // a late answer for the promotion opened before is dropped
    loadPrinter()
    try {
      const res = await getPromotionCodeCardsInfo(props.promotion._id)
      info.value = res.data
      const first = res.data?.itemNames?.[0] || ''
      pickedItem.value = first
      itemName.value = first
      unusedOnly.value = true
      codeStyle.value = 'barcode'
      sku.value = skuOf(first)
      message.value = ''
      loadVoucherPrint()
    } catch (err: any) {
      loadError.value = err?.response?.data?.message || err?.message || 'Could not read the promotion'
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

// The preview follows the label size, resolution, item name and code choice.
watch(
  () => [
    output.value,
    info.value,
    itemName.value,
    unusedOnly.value,
    printer.value.widthMm,
    printer.value.heightMm,
    printer.value.dpi,
  ],
  () => {
    if (output.value !== 'labels' || !info.value || !codesToPrint.value) return
    clearTimeout(previewTimer)
    previewTimer = setTimeout(loadPreview, 400)
  },
)

// The slip's preview follows every text on the slip, the code choice and the print width.
watch(
  () => [
    slipOnPrinter.value,
    info.value,
    itemName.value,
    sku.value,
    message.value,
    voucherPrint.value.brand,
    voucherPrint.value.store,
    unusedOnly.value,
    voucherPrint.value.receipt.widthDots,
  ],
  () => {
    clearTimeout(slipPreviewTimer)
    if (!slipOnPrinter.value || !info.value || !codesToPrint.value || tooLong()) return
    slipPreviewTimer = setTimeout(loadSlipPreview, 400)
  },
)

const labelParams = () => ({
  itemName: itemName.value.trim(),
  unusedOnly: unusedOnly.value,
  widthMm: Number(printer.value.widthMm),
  heightMm: Number(printer.value.heightMm),
  gapMm: Number(printer.value.gapMm),
  dpi: Number(printer.value.dpi),
})

async function loadPreview() {
  const seq = ++previewSeq
  previewLoading.value = true
  try {
    const res = await previewPromotionCodeLabel(props.promotion._id, labelParams())
    if (seq !== previewSeq) return
    preview.value = res.data
    previewError.value = ''
  } catch (err: any) {
    if (seq !== previewSeq) return
    preview.value = null
    previewError.value = err?.response?.data?.message || err?.message || 'Could not draw the label'
  } finally {
    if (seq === previewSeq) previewLoading.value = false
  }
}

// What a voucher and a slip share, then the A5 page's footer and the slip's store name
const voucherParams = () => ({
  itemName: itemName.value.trim(),
  sku: sku.value.trim(),
  message: message.value.trim(),
  brand: voucherPrint.value.brand.trim(),
  unusedOnly: unusedOnly.value,
})
const a5Params = () => ({
  ...voucherParams(),
  tagline: voucherPrint.value.tagline.trim(),
  website: voucherPrint.value.website.trim(),
})
const slipParams = () => ({ ...voucherParams(), store: voucherPrint.value.store.trim() })

async function loadSlipPreview() {
  const seq = ++slipPreviewSeq
  slipPreviewLoading.value = true
  try {
    const res = await previewPromotionSlip(props.promotion._id, {
      ...slipParams(),
      widthDots: voucherPrint.value.receipt.widthDots,
    })
    if (seq !== slipPreviewSeq) return
    slipPreview.value = res.data
    slipPreviewError.value = ''
  } catch (err: any) {
    if (seq !== slipPreviewSeq) return
    slipPreview.value = null
    slipPreviewError.value = err?.response?.data?.message || err?.message || 'Could not draw the slip'
  } finally {
    if (seq === slipPreviewSeq) slipPreviewLoading.value = false
  }
}

function close() {
  emits('update:modelValue', false)
}

async function download() {
  if (!info.value || !codesToPrint.value) return
  downloading.value = true
  try {
    const blob = await downloadPromotionCodeCards(props.promotion._id, {
      itemName: itemName.value.trim(),
      unusedOnly: unusedOnly.value,
      codeStyle: codeStyle.value,
    })
    const safeName = String(props.promotion.name || 'promotion').replace(/[^a-zA-Z0-9-_]+/g, '_')
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${safeName}-cards.pdf`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    close()
  } catch (err: any) {
    init({ message: err?.message || 'Could not make the PDF', color: 'danger' })
  } finally {
    downloading.value = false
  }
}

async function print(test: boolean) {
  if (!info.value || !codesToPrint.value || !ipValid()) return
  printing.value = true
  savePrinter()
  try {
    const res = await printPromotionCodeLabels(props.promotion._id, {
      ...labelParams(),
      printerIp: String(printer.value.ip).trim(),
      printerPort: Number(printer.value.port) || 9100,
      rotate: !!printer.value.rotate,
      offsetMm: Number(printer.value.offsetMm) || 0,
      offsetXMm: Number(printer.value.offsetXMm) || 0,
      test,
    })
    const n = res.data?.printed ?? 0
    init({
      message: `${n} label${n === 1 ? '' : 's'} sent to ${res.data?.printer}.`,
      color: 'success',
    })
  } catch (err: any) {
    init({
      message: err?.response?.data?.message || err?.message || 'Could not print the labels',
      color: 'danger',
      duration: 10000,
    })
  } finally {
    printing.value = false
  }
}

// The A5 vouchers, or the slips as an 80 mm wide PDF
async function downloadVoucher() {
  if (!info.value || !codesToPrint.value) return
  downloading.value = true
  saveVoucherPrint()
  const a5 = output.value === 'voucher'
  const params = a5 ? { format: 'a5', ...a5Params() } : { format: 'slip', ...slipParams() }
  const safeName = String(props.promotion.name || 'promotion').replace(/[^a-zA-Z0-9-_]+/g, '_')
  try {
    const blob = await downloadPromotionVoucher(props.promotion._id, params)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${safeName}-${a5 ? 'voucher-a5' : 'slips'}.pdf`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    close()
  } catch (err: any) {
    init({ message: err?.message || 'Could not make the PDF', color: 'danger' })
  } finally {
    downloading.value = false
  }
}

async function printSlips(what: 'test' | 'all' | 'rest') {
  if (!info.value || !codesToPrint.value || !receiptIpValid()) return
  const promotionId = props.promotion._id
  const { ip, port, widthDots, cut } = voucherPrint.value.receipt
  // As the box is now: what is typed while the slips come out counts for the next print
  const body = {
    ...slipParams(),
    printerIp: ip.trim(),
    printerPort: Number(port) || 9100,
    widthDots,
    cut,
    test: what === 'test',
  }
  const rest = what === 'rest' ? restNow() : null
  let from = rest?.from ?? 0
  let done = rest?.done ?? 0
  let total = rest ? rest.done + rest.left : codesToPrint.value
  let lastCode = rest?.lastCode ?? ''
  let confirms = rest?.confirms ?? '' // address of a printer that says when it is done (some never do)
  const stopped = (why: string) => {
    const note = [why, `Stopped after ${done} of ${counted(total, 'slip')}.`]
    if (why && lastCode) {
      note.push(`The last one done has the code ${lastCode}: if others came out after it, throw them away,`)
      note.push('"Print the rest" prints them again.')
    }
    slipRest.value = {
      promotionId,
      unusedOnly: body.unusedOnly,
      from,
      done,
      left: total - done,
      lastCode,
      confirms,
      note: note.filter(Boolean).join(' '),
    }
  }
  printing.value = true
  stopAsked.value = false
  saveVoucherPrint()
  if (!body.test) {
    slipRest.value = null
    slipRun.value = { done, total }
  }
  try {
    for (;;) {
      const { data } = await printPromotionSlips(promotionId, { ...body, from })
      if (confirms === data.printer && !data.confirmed) {
        // Out of paper, most likely: these slips are not counted, so none is lost
        const why = `The printer at ${data.printer} did not say that it finished.`
        init({ message: why, color: 'danger', duration: 10000 })
        stopped(why)
        break
      }
      if (data.confirmed) confirms = data.printer
      done += data.printed
      total = data.total
      lastCode = data.lastCode || ''
      if (data.next === null) {
        init({ message: `${counted(done, 'slip')} sent to ${data.printer}.`, color: 'success' })
        break
      }
      from = data.next
      slipRun.value = { done, total }
      if (stopAsked.value) {
        stopped('')
        break
      }
    }
  } catch (err: any) {
    const why = err?.response?.data?.message || err?.message || 'Could not print the slips'
    init({ message: why, color: 'danger', duration: 10000 })
    // maybePrinted: the printer took this batch and broke off, so some of it may be on the paper
    if (done || err?.response?.data?.maybePrinted) stopped(why)
  } finally {
    printing.value = false
    slipRun.value = null
  }
}
</script>

<template>
  <VaModal
    :model-value="modelValue"
    :size="output === 'pdf' ? 'small' : 'medium'"
    :title="`Code cards — ${promotion?.name || ''}`"
    :no-dismiss="!!slipRun"
    hide-default-actions
    @update:modelValue="emits('update:modelValue', $event)"
  >
    <div v-if="loading" class="py-6 flex justify-center">
      <VaProgressCircle indeterminate size="small" />
    </div>

    <div v-else-if="loadError" class="text-red-600 py-2">{{ loadError }}</div>

    <div v-else-if="info" class="flex flex-col gap-4">
      <VaButtonToggle v-model="output" :options="outputOptions" :disabled="!!slipRun" size="small" class="w-fit" />

      <template v-if="output === 'pdf'">
        <p class="text-sm text-slate-600">
          A4 sheets, {{ info.cardsPerPage }} cards per page (85 × 55 mm, with cut lines). Each card: the logo, one code,
          the item name.
        </p>

        <div class="flex flex-col gap-1">
          <span class="text-sm text-slate-600">Code on the card</span>
          <VaRadio
            v-model="codeStyle"
            :options="codeStyleOptions"
            value-by="value"
            text-by="text"
            size="small"
            class="w-fit"
          />
        </div>
      </template>

      <template v-else-if="output === 'labels'">
        <p class="text-sm text-slate-600">
          One label per code: the logo, the code as a barcode, the item name. Our server sends the labels to the printer
          (TSPL: TSC, Xprinter, Godex), so the printer must be reachable from the server — a public IP or a port forward
          to the printer.
        </p>
        <div class="flex gap-3">
          <VaInput v-model="printer.ip" label="Printer IP" placeholder="192.168.1.50" class="grow" />
          <VaInput v-model.number="printer.port" label="Port" type="number" class="w-28" />
        </div>
        <div class="flex flex-wrap gap-3">
          <VaInput v-model.number="printer.widthMm" label="Label width (mm)" type="number" class="w-36" />
          <VaInput v-model.number="printer.heightMm" label="Label height (mm)" type="number" class="w-36" />
          <VaInput v-model.number="printer.gapMm" label="Gap between labels (mm)" type="number" class="w-44" />
          <VaInput
            v-model.number="printer.offsetMm"
            label="Move down (mm)"
            type="number"
            step="0.5"
            class="w-36"
            title="If the top is cut off, move it down; a negative number moves it up."
          />
          <VaInput
            v-model.number="printer.offsetXMm"
            label="Move right (mm)"
            type="number"
            step="0.5"
            class="w-36"
            title="A negative number moves it left."
          />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-sm text-slate-600">Printer resolution</span>
          <VaRadio
            v-model="printer.dpi"
            :options="dpiOptions"
            value-by="value"
            text-by="text"
            size="small"
            class="w-fit"
          />
          <span class="text-xs text-slate-500">
            Not sure? Most label printers are 203 dpi. Print a test label: if it comes out small in a corner, choose
            300; if it is cut off, choose 203.
          </span>
        </div>
        <VaCheckbox v-model="printer.rotate" label="Print the other way up" />
      </template>

      <template v-else>
        <p v-if="output === 'voucher'" class="text-sm text-slate-600">
          One A5 page per code: the colour gift voucher with the logo, the gift's name, your message, the code as a QR
          code and a barcode.
        </p>
        <p v-else class="text-sm text-slate-600">
          One slip per code for an 80 mm receipt printer: the logo, the gift's name, your message, the code as a QR code
          and a barcode.
        </p>

        <VaButtonToggle
          v-if="output === 'slip'"
          v-model="slipTarget"
          :options="slipTargetOptions"
          :disabled="!!slipRun"
          size="small"
          class="w-fit"
        />

        <template v-if="slipOnPrinter">
          <p class="text-sm text-slate-600">
            Our server sends the slips to the receipt printer (ESC/POS, most 80 mm receipt printers), so the printer
            must be reachable from the server — a public IP or a port forward to the printer.
          </p>
          <div class="flex gap-3">
            <VaInput v-model="voucherPrint.receipt.ip" label="Printer IP" placeholder="192.168.1.60" class="grow" />
            <VaInput v-model.number="voucherPrint.receipt.port" label="Port" type="number" class="w-28" />
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-sm text-slate-600">Print width</span>
            <VaRadio
              v-model="voucherPrint.receipt.widthDots"
              :options="widthDotsOptions"
              value-by="value"
              text-by="text"
              size="small"
              class="w-fit"
            />
            <span class="text-xs text-slate-500">If the right side of the slip is cut off, choose 512.</span>
          </div>
          <VaCheckbox v-model="voucherPrint.receipt.cut" label="Cut the paper after each slip" />
        </template>
      </template>

      <VaSelect
        v-if="info.itemNames.length > 1"
        v-model="pickedItem"
        label="Item from the promotion"
        :options="info.itemNames"
      />
      <VaInput
        v-if="output === 'pdf' || output === 'labels'"
        v-model="itemName"
        :label="output === 'pdf' ? 'Item name on the cards' : 'Item name on the labels'"
        :maxlength="MAX_ITEM_NAME"
        placeholder="Printed at the bottom"
        counter
      />
      <template v-else>
        <VaInput
          v-model="itemName"
          v-max-chars="MAX_ITEM_NAME"
          label="Gift name on the voucher"
          :max-length="MAX_ITEM_NAME"
          placeholder="e.g. MYSTERY BOX 2027"
          counter
        />
        <VaInput
          v-model="sku"
          v-max-chars="MAX_SKU"
          label="SKU"
          messages="The item's article code; leave empty to print none."
        />
        <VaInput
          v-model="message"
          v-max-chars="MAX_MESSAGE"
          label="Message"
          :max-length="MAX_MESSAGE"
          placeholder="A short message from head office (optional)"
          counter
        />
        <VaInput
          v-model="voucherPrint.brand"
          v-max-chars="MAX_BRAND"
          label="Shop name in the texts"
          :messages="brandHint()"
        />
        <div v-if="output === 'voucher'" class="flex flex-wrap gap-3">
          <VaInput
            v-model="voucherPrint.tagline"
            v-max-chars="MAX_TAGLINE"
            label="Footer, middle"
            placeholder="e.g. MOTIVATED TO AMAZE"
            class="grow"
          />
          <VaInput
            v-model="voucherPrint.website"
            v-max-chars="MAX_WEBSITE"
            label="Footer, right"
            placeholder="e.g. POWTHESHOP.COM"
            class="grow"
          />
        </div>
        <VaInput
          v-else
          v-model="voucherPrint.store"
          v-max-chars="MAX_STORE"
          label="Store name on the slip"
          messages="Printed at the top with the date and time of printing."
        />
        <p v-if="info.validFrom && info.validUntil" class="text-sm text-slate-600">
          Valid {{ info.validFrom }} – {{ info.validUntil }}: the promotion has not started yet, so the first day is
          printed too.
        </p>
        <p v-else-if="info.validUntil" class="text-sm text-slate-600">
          Valid until {{ info.validUntil }} (the last day the codes work).
        </p>
        <p v-if="info.zonesLeftOut?.length" class="text-sm text-amber-700">
          These codes do not work at {{ info.zonesLeftOut.join(', ') }}, but the voucher says "in any … store". Add
          {{ info.zonesLeftOut.length === 1 ? 'that shop' : 'those shops' }} to the promotion, or say in the message
          where the gift can be collected.
        </p>
      </template>

      <VaCheckbox v-model="unusedOnly" :label="`Only codes not used yet (${info.unusedCodes} of ${info.totalCodes})`" />

      <p v-if="info.hasLogo" class="text-sm text-slate-600">Logo: the outlet's logo.</p>
      <p v-else class="text-sm text-amber-700">
        This outlet has no logo, so "{{ info.outletName }}" is printed at the top. Add a logo on the outlet form to
        print it instead.
      </p>

      <template v-if="output === 'pdf'">
        <p v-if="codesToPrint > info.maxCodes" class="text-sm text-red-600">
          {{ codesToPrint }} codes: at most {{ info.maxCodes }} fit in one PDF.
        </p>
        <p v-else-if="!codesToPrint" class="text-sm text-red-600">No codes to print.</p>
        <p v-else class="text-sm text-slate-600">
          {{ codesToPrint }} cards, {{ pages }} page{{ pages === 1 ? '' : 's' }}.
        </p>
      </template>

      <template v-else-if="output === 'labels'">
        <div class="flex flex-col items-center gap-2">
          <span class="text-sm text-slate-600 self-start">Preview (first code, as printed)</span>
          <div class="min-h-24 flex items-center justify-center">
            <VaProgressCircle v-if="previewLoading && !preview" indeterminate size="small" />
            <img
              v-else-if="preview"
              :src="preview.image"
              alt="Label preview"
              class="border border-dashed border-slate-400 bg-white"
              :style="{ width: `${Math.min(Number(printer.widthMm) * 5, 520)}px`, imageRendering: 'pixelated' }"
            />
          </div>
          <p v-if="previewError" class="text-sm text-red-600 self-start">{{ previewError }}</p>
          <p v-else-if="preview?.warning" class="text-sm text-amber-700 self-start">{{ preview.warning }}</p>
        </div>
        <p v-if="!codesToPrint" class="text-sm text-red-600">No codes to print.</p>
        <p v-else-if="codesToPrint > MAX_PRINT_LABELS" class="text-sm text-red-600">
          {{ codesToPrint }} codes: at most {{ MAX_PRINT_LABELS }} labels in one print.
        </p>
        <p v-else-if="printer.ip && !ipValid()" class="text-sm text-red-600">
          Printer IP: an address like 192.168.1.50.
        </p>
      </template>

      <template v-else-if="slipOnPrinter">
        <div v-if="codesToPrint && !tooLong()" class="flex flex-col items-center gap-2">
          <span class="text-sm text-slate-600 self-start">Preview (first code, as printed)</span>
          <div class="min-h-24 flex items-center justify-center">
            <VaProgressCircle v-if="slipPreviewLoading && !slipPreview" indeterminate size="small" />
            <img
              v-else-if="slipPreview"
              :src="slipPreview.image"
              alt="Slip preview"
              class="border border-dashed border-slate-400 bg-white"
              :style="{ width: '288px', imageRendering: 'pixelated' }"
            />
          </div>
          <span v-if="slipPreview" class="text-xs text-slate-500">
            {{ Math.round(slipPreview.heightMm * 10) / 10 }} mm long
          </span>
          <p v-if="slipPreviewError" class="text-sm text-red-600 self-start">{{ slipPreviewError }}</p>
          <p v-else-if="slipPreview?.warning" class="text-sm text-amber-700 self-start">{{ slipPreview.warning }}</p>
        </div>
        <p v-if="!codesToPrint" class="text-sm text-red-600">No codes to print.</p>
        <p v-else-if="codesToPrint > maxSlips()" class="text-sm text-red-600">
          {{ codesToPrint }} codes: at most {{ maxSlips() }} slips in one print.
        </p>
        <p v-else-if="tooLong()" class="text-sm text-red-600">{{ tooLong() }}</p>
        <p v-else-if="voucherPrint.receipt.ip && !receiptIpValid()" class="text-sm text-red-600">
          Printer IP: an address like 192.168.1.60.
        </p>
        <p v-if="slipRun" class="text-sm text-slate-600">
          Printing: {{ slipRun.done }} of {{ counted(slipRun.total, 'slip') }} done. Keep this box open.
        </p>
        <p v-else-if="restNow()" class="text-sm text-amber-700">{{ restNow()?.note }}</p>
      </template>

      <template v-else>
        <p v-if="!codesToPrint" class="text-sm text-red-600">No codes to print.</p>
        <p v-else-if="codesToPrint > maxVoucherPages()" class="text-sm text-red-600">
          {{ codesToPrint }} codes: at most {{ maxVoucherPages() }} fit in one PDF.
        </p>
        <p v-else-if="tooLong()" class="text-sm text-red-600">{{ tooLong() }}</p>
        <p v-else-if="output === 'voucher'" class="text-sm text-slate-600">
          {{ counted(codesToPrint, 'voucher') }}, one per A5 page.
        </p>
        <p v-else class="text-sm text-slate-600">{{ counted(codesToPrint, 'slip') }}, one per page.</p>
      </template>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <VaButton preset="secondary" :disabled="!!slipRun" @click="close">Cancel</VaButton>
        <VaButton
          v-if="output === 'pdf'"
          color="primary"
          :loading="downloading"
          :disabled="!info || !codesToPrint || codesToPrint > info.maxCodes"
          @click="download"
        >
          Download PDF
        </VaButton>
        <template v-else-if="output === 'labels'">
          <VaButton
            preset="secondary"
            border-color="primary"
            :loading="printing"
            :disabled="!info || !codesToPrint || !ipValid()"
            @click="print(true)"
          >
            Print test label
          </VaButton>
          <VaButton
            color="primary"
            :loading="printing"
            :disabled="!info || !codesToPrint || !ipValid() || codesToPrint > MAX_PRINT_LABELS"
            @click="print(false)"
          >
            Print {{ codesToPrint }} label{{ codesToPrint === 1 ? '' : 's' }}
          </VaButton>
        </template>
        <VaButton v-else-if="slipRun" color="danger" :disabled="stopAsked" @click="stopAsked = true">
          {{ stopAsked ? 'Stopping after these slips…' : 'Stop' }}
        </VaButton>
        <template v-else-if="slipOnPrinter">
          <VaButton
            preset="secondary"
            border-color="primary"
            :loading="printing"
            :disabled="!info || !codesToPrint || !receiptIpValid() || !!tooLong()"
            @click="printSlips('test')"
          >
            Print test slip
          </VaButton>
          <VaButton
            color="primary"
            :preset="restNow() ? 'secondary' : undefined"
            :border-color="restNow() ? 'primary' : undefined"
            :loading="printing"
            :disabled="!info || !codesToPrint || !receiptIpValid() || !!tooLong() || codesToPrint > maxSlips()"
            @click="printSlips('all')"
          >
            Print {{ restNow() ? 'all ' : '' }}{{ counted(codesToPrint, 'slip') }}
          </VaButton>
          <VaButton
            v-if="restNow()"
            color="primary"
            :loading="printing"
            :disabled="!receiptIpValid() || !!tooLong()"
            @click="printSlips('rest')"
          >
            Print the rest ({{ restNow()?.left }})
          </VaButton>
        </template>
        <VaButton
          v-else
          color="primary"
          :loading="downloading"
          :disabled="!info || !codesToPrint || !!tooLong() || codesToPrint > maxVoucherPages()"
          @click="downloadVoucher"
        >
          Download PDF
        </VaButton>
      </div>
    </template>
  </VaModal>
</template>
