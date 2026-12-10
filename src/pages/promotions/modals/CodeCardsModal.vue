<script setup lang="ts">
// Code cards download (George, 10 Dec 2026, POW): an A4 PDF, 10 cards per page,
// each card = the outlet's logo, one code, the item name. The item name is
// picked here (prefilled with the promotion's first selected item, editable).
// The code prints as a QR code (with the code beside it) or, George 10 Dec 2026
// ("in the pdf instead of the code give the barcode"), as a barcode alone.
import { ref, watch, computed } from 'vue'
import { useToast } from 'vuestic-ui'
import { getPromotionCodeCardsInfo, downloadPromotionCodeCards } from '../services/promotionService'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  promotion: { type: Object, default: () => ({}) },
})
const emits = defineEmits(['update:modelValue'])
const { init } = useToast()

const MAX_ITEM_NAME = 80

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

const codesToPrint = computed(() => {
  if (!info.value) return 0
  return unusedOnly.value ? info.value.unusedCodes : info.value.totalCodes
})
const pages = computed(() => Math.ceil(codesToPrint.value / (info.value?.cardsPerPage || 10)))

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
</script>

<template>
  <VaModal
    :model-value="modelValue"
    size="small"
    :title="`Code cards — ${promotion?.name || ''}`"
    hide-default-actions
    @update:modelValue="emits('update:modelValue', $event)"
  >
    <div v-if="loading" class="py-6 flex justify-center">
      <VaProgressCircle indeterminate size="small" />
    </div>

    <div v-else-if="loadError" class="text-red-600 py-2">{{ loadError }}</div>

    <div v-else-if="info" class="flex flex-col gap-4">
      <p class="text-sm text-slate-600">
        A4 sheets, {{ info.cardsPerPage }} cards per page (85 × 55 mm, with cut lines). Each card: the logo, one code,
        the item name.
      </p>

      <div class="flex flex-col gap-1">
        <span class="text-sm text-slate-600">Code on the card</span>
        <VaRadio v-model="codeStyle" :options="codeStyleOptions" value-by="value" text-by="text" size="small" class="w-fit" />
      </div>

      <VaSelect
        v-if="info.itemNames.length > 1"
        v-model="pickedItem"
        label="Item from the promotion"
        :options="info.itemNames"
      />
      <VaInput
        v-model="itemName"
        label="Item name on the cards"
        :maxlength="MAX_ITEM_NAME"
        placeholder="Printed at the bottom of every card"
        counter
      />

      <VaCheckbox
        v-model="unusedOnly"
        :label="`Only codes not used yet (${info.unusedCodes} of ${info.totalCodes})`"
      />

      <p v-if="info.hasLogo" class="text-sm text-slate-600">Logo: the outlet's logo.</p>
      <p v-else class="text-sm text-amber-700">
        This outlet has no logo, so "{{ info.outletName }}" is printed at the top. Add a logo on the outlet form to
        print it instead.
      </p>

      <p v-if="codesToPrint > info.maxCodes" class="text-sm text-red-600">
        {{ codesToPrint }} codes: at most {{ info.maxCodes }} fit in one PDF.
      </p>
      <p v-else-if="!codesToPrint" class="text-sm text-red-600">No codes to print.</p>
      <p v-else class="text-sm text-slate-600">{{ codesToPrint }} cards, {{ pages }} page{{ pages === 1 ? '' : 's' }}.</p>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <VaButton preset="secondary" @click="close">Cancel</VaButton>
        <VaButton
          color="primary"
          :loading="downloading"
          :disabled="!info || !codesToPrint || codesToPrint > info.maxCodes"
          @click="download"
        >
          Download PDF
        </VaButton>
      </div>
    </template>
  </VaModal>
</template>
