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
import { ref, watch, computed } from 'vue'
import { useToast } from 'vuestic-ui'
import {
  getPromotionCodeCardsInfo,
  downloadPromotionCodeCards,
  previewPromotionCodeLabel,
  printPromotionCodeLabels,
} from '../services/promotionService'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  promotion: { type: Object, default: () => ({}) },
})
const emits = defineEmits(['update:modelValue'])
const { init } = useToast()

const MAX_ITEM_NAME = 80
const MAX_PRINT_LABELS = 1000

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

// PDF or label printer
const output = ref<'pdf' | 'labels'>('pdf')
const outputOptions = [
  { label: 'PDF (A4 sheets)', value: 'pdf' },
  { label: 'Label printer', value: 'labels' },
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
const ipValid = computed(() => /^(\d{1,3})(\.\d{1,3}){3}$/.test(String(printer.value.ip || '').trim()))

watch(pickedItem, (v) => {
  if (v) itemName.value = v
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
    loadPrinter()
    try {
      const res = await getPromotionCodeCardsInfo(props.promotion._id)
      info.value = res.data
      const first = res.data?.itemNames?.[0] || ''
      pickedItem.value = first
      itemName.value = first
      unusedOnly.value = true
      codeStyle.value = 'barcode'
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
  if (!info.value || !codesToPrint.value || !ipValid.value) return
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
</script>

<template>
  <VaModal
    :model-value="modelValue"
    :size="output === 'labels' ? 'medium' : 'small'"
    :title="`Code cards — ${promotion?.name || ''}`"
    hide-default-actions
    @update:modelValue="emits('update:modelValue', $event)"
  >
    <div v-if="loading" class="py-6 flex justify-center">
      <VaProgressCircle indeterminate size="small" />
    </div>

    <div v-else-if="loadError" class="text-red-600 py-2">{{ loadError }}</div>

    <div v-else-if="info" class="flex flex-col gap-4">
      <VaButtonToggle v-model="output" :options="outputOptions" size="small" class="w-fit" />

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

      <template v-else>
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

      <VaSelect
        v-if="info.itemNames.length > 1"
        v-model="pickedItem"
        label="Item from the promotion"
        :options="info.itemNames"
      />
      <VaInput
        v-model="itemName"
        :label="output === 'pdf' ? 'Item name on the cards' : 'Item name on the labels'"
        :maxlength="MAX_ITEM_NAME"
        placeholder="Printed at the bottom"
        counter
      />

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

      <template v-else>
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
        <p v-else-if="printer.ip && !ipValid" class="text-sm text-red-600">Printer IP: an address like 192.168.1.50.</p>
      </template>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <VaButton preset="secondary" @click="close">Cancel</VaButton>
        <VaButton
          v-if="output === 'pdf'"
          color="primary"
          :loading="downloading"
          :disabled="!info || !codesToPrint || codesToPrint > info.maxCodes"
          @click="download"
        >
          Download PDF
        </VaButton>
        <template v-else>
          <VaButton
            preset="secondary"
            border-color="primary"
            :loading="printing"
            :disabled="!info || !codesToPrint || !ipValid"
            @click="print(true)"
          >
            Print test label
          </VaButton>
          <VaButton
            color="primary"
            :loading="printing"
            :disabled="!info || !codesToPrint || !ipValid || codesToPrint > MAX_PRINT_LABELS"
            @click="print(false)"
          >
            Print {{ codesToPrint }} label{{ codesToPrint === 1 ? '' : 's' }}
          </VaButton>
        </template>
      </div>
    </template>
  </VaModal>
</template>
