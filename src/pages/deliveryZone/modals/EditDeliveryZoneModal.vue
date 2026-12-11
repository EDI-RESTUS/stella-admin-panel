<template>
  <VaModal
    v-model="isVisible"
    class="big-modal"
    :mobile-fullscreen="false"
    size="large"
    hide-default-actions
    close-button
  >
    <template #header>
      <h1 class="va-h6 mb-2">Edit Delivery Zone — {{ zoneName }}</h1>
    </template>

    <div v-if="loading" class="flex justify-center py-8">
      <VaProgressCircle indeterminate />
    </div>

    <div v-else class="flex flex-col gap-6">
      <!-- The shop's brand (an outlet with one menu per shop only), saved
           with PATCH /deliveryZones/:id {brandKey} only when changed. -->
      <div v-if="shopMenus">
        <h3 class="va-h6 mb-3">Brand</h3>
        <VaSelect v-model="brandKey" :options="brandChoices" value-by="value" class="max-w-[300px]" />
        <div class="va-text-secondary text-xs mt-1">
          The shop's brand. Shops of different brands may list the same postal code.
        </div>
      </div>

      <!-- Postal Codes Section -->
      <div>
        <h3 class="va-h6 mb-3">Postal Codes</h3>
        <!-- Add postal code input -->
        <div class="flex items-center gap-2 mb-3">
          <VaInput
            v-model="newPostalCode"
            placeholder="Enter postal code"
            size="small"
            class="flex-1"
            @keyup.enter="addPostalCode"
          />
          <VaButton size="small" color="success" icon="add" @click="addPostalCode" />
        </div>
        <div
          v-if="postalCodes.length"
          class="flex flex-wrap gap-2 bg-blue-50 p-4 rounded-lg max-h-[30vh] overflow-y-auto"
        >
          <VaBadge
            v-for="(code, index) in postalCodes"
            :key="code"
            :text="code"
            :color="addedCodes.includes(code) ? '#4CAF50' : '#B3D943'"
          >
            <template #text>
              <span class="flex items-center gap-1 px-1">
                <span class="cursor-pointer hover:underline" @click="openAddressesModal(code)">
                  {{ code }}
                </span>
                <VaIcon
                  name="close"
                  size="12px"
                  class="cursor-pointer hover:text-red-500"
                  @click.stop="removePostalCode(index)"
                />
              </span>
            </template>
          </VaBadge>
        </div>
        <p v-else class="text-gray-500 italic">No postal codes assigned</p>
      </div>

      <!-- Meeting Points Section -->
      <div>
        <h3 class="va-h6 mb-3">Meeting Points</h3>
        <div v-if="meetingPoints.length" class="flex flex-col gap-3 max-h-[40vh] overflow-y-auto">
          <VaCard v-for="(mp, index) in meetingPoints" :key="mp._id || index" class="meeting-point-card">
            <VaCardContent>
              <!-- View mode -->
              <div v-if="editingMpIndex !== index" class="flex items-start justify-between gap-3">
                <div class="flex-1 min-w-0">
                  <div class="font-semibold text-sm mb-1">{{ mp.designation }}</div>
                  <div class="text-xs text-gray-600">{{ mp.address }}</div>
                  <div class="text-xs text-gray-500 mt-1">
                    <span v-if="mp.city">{{ mp.city }}</span>
                    <span v-if="mp.city && mp.postalCode"> · </span>
                    <span v-if="mp.postalCode">{{ mp.postalCode }}</span>
                    <span v-if="mp.district"> · {{ mp.district }}</span>
                  </div>
                </div>
                <div class="flex gap-1">
                  <VaButton preset="plain" size="small" color="primary" icon="mso-edit" @click="startEditMp(index)" />
                  <VaButton
                    preset="plain"
                    size="small"
                    color="danger"
                    icon="mso-delete"
                    :disabled="mpLoading"
                    @click="deleteMeetingPoint(mp, index)"
                  />
                </div>
              </div>
              <!-- Edit mode -->
              <div v-else class="flex flex-col gap-2">
                <VaInput v-model="mpForm.designation" label="Designation" size="small" />
                <VaInput v-model="mpForm.address" label="Address" size="small" />
                <div class="grid grid-cols-2 gap-2">
                  <VaInput v-model="mpForm.streetName" label="Street Name" size="small" />
                  <VaInput v-model="mpForm.streetNo" label="Street No" size="small" />
                </div>
                <div class="grid grid-cols-3 gap-2">
                  <VaSelect
                    v-model="mpForm.city"
                    label="City"
                    size="small"
                    :options="cityOptions"
                    clearable
                  />
                  <VaInput v-model="mpForm.postalCode" label="Postal Code" size="small" />
                  <VaSelect
                    v-model="mpForm.district"
                    label="District"
                    size="small"
                    :options="mpDistrictOptions"
                    :disabled="!mpForm.city"
                    clearable
                  />
                </div>
                <div class="flex justify-end gap-2 mt-1">
                  <VaButton size="small" preset="secondary" @click="cancelEditMp">Cancel</VaButton>
                  <VaButton size="small" :disabled="mpLoading" @click="saveEditMp(mp)">Save</VaButton>
                </div>
              </div>
            </VaCardContent>
          </VaCard>
        </div>
        <p v-else class="text-gray-500 italic">No meeting points assigned</p>

        <!-- Add Meeting Point -->
        <div v-if="showAddMpForm" class="mt-3">
          <VaCard class="meeting-point-card">
            <VaCardContent class="flex flex-col gap-2">
              <VaInput v-model="mpForm.designation" label="Designation" size="small" />
              <VaInput v-model="mpForm.address" label="Address" size="small" />
              <div class="grid grid-cols-2 gap-2">
                <VaInput v-model="mpForm.streetName" label="Street Name" size="small" />
                <VaInput v-model="mpForm.streetNo" label="Street No" size="small" />
              </div>
              <div class="grid grid-cols-3 gap-2">
                <VaSelect
                  v-model="mpForm.city"
                  label="City"
                  size="small"
                  :options="cityOptions"
                  clearable
                />
                <VaInput v-model="mpForm.postalCode" label="Postal Code" size="small" />
                <VaSelect
                  v-model="mpForm.district"
                  label="District"
                  size="small"
                  :options="mpDistrictOptions"
                  :disabled="!mpForm.city"
                  clearable
                />
              </div>
              <div class="flex justify-end gap-2 mt-1">
                <VaButton size="small" preset="secondary" @click="showAddMpForm = false">Cancel</VaButton>
                <VaButton size="small" :disabled="mpLoading" @click="addMeetingPoint">Add</VaButton>
              </div>
            </VaCardContent>
          </VaCard>
        </div>
        <VaButton v-if="!showAddMpForm" class="mt-3" size="small" color="primary" icon="add" @click="openAddMpForm">
          Add Meeting Point
        </VaButton>
      </div>

      <!-- Opening Times (the shop's own hours, display only) -->
      <div>
        <h3 class="va-h6 mb-3">Opening Times</h3>
        <OpeningTimesByDay v-model="openingTimes" :remembered="openingTimesLastWeek" :disabled="loading" />
      </div>
    </div>

    <template #footer>
      <div class="flex justify-between mt-4">
        <VaButton color="danger" :disabled="loading" @click="deleteZone">Delete Delivery Zone</VaButton>
        <VaButton :disabled="loading" @click="save">Update</VaButton>
      </div>
    </template>
  </VaModal>
  <PostalCodeAddressesModal
    v-if="showAddressesModal"
    :postal-code="selectedPostalCode"
    @cancel="showAddressesModal = false"
  />
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import axios from 'axios'
import { useToast, useModal } from 'vuestic-ui'
import { useServiceStore } from '@/stores/services'
import PostalCodeAddressesModal from './PostalCodeAddressesModal.vue'
import OpeningTimesByDay from '@/components/opening-times/OpeningTimesByDay.vue'
import { firstProblem, fromStored, toPayload, type ZoneOpeningTimes } from '@/services/openingTimes'
import { NO_BRAND, brandOptions, useShopMenus } from '@/composables/useShopMenus'

const cityDistrictMap: Record<string, string> = {
  // Lemesos (Limassol)
  Lemesos: 'Lemesos',
  Limassol: 'Lemesos',
  Germasogeia: 'Lemesos',
  'Mesa Geitonia': 'Lemesos',
  Ypsonas: 'Lemesos',
  Polemidia: 'Lemesos',
  Ekali: 'Lemesos',
  Pyrgos: 'Lemesos',
  Parekklisia: 'Lemesos',
  'Agios Tychonas': 'Lemesos',
  Souni: 'Lemesos',
  Moni: 'Lemesos',
  // Lefkosia (Nicosia)
  Lefkosia: 'Lefkosia',
  Nicosia: 'Lefkosia',
  Strovolos: 'Lefkosia',
  Lakatamia: 'Lefkosia',
  Aglandjia: 'Lefkosia',
  Engomi: 'Lefkosia',
  Latsia: 'Lefkosia',
  Dali: 'Lefkosia',
  Geri: 'Lefkosia',
  Kallithea: 'Lefkosia',
  Archangelos: 'Lefkosia',
  // Larnaka
  Larnaka: 'Larnaka',
  Larnaca: 'Larnaka',
  Aradippou: 'Larnaka',
  Livadia: 'Larnaka',
  'Dromolaxia-Meneou': 'Larnaka',
  Pervolia: 'Larnaka',
  Kiti: 'Larnaka',
  Mazotos: 'Larnaka',
  // Pafos (Paphos)
  Pafos: 'Pafos',
  Paphos: 'Pafos',
  Geroskipou: 'Pafos',
  Chloraka: 'Pafos',
  Emba: 'Pafos',
  Peyia: 'Pafos',
  Tala: 'Pafos',
  Tremithousa: 'Pafos',
  Mesogi: 'Pafos',
  // Ammochostos (Famagusta)
  Ammochostos: 'Ammochostos',
  Paralimni: 'Ammochostos',
  Deryneia: 'Ammochostos',
  Sotira: 'Ammochostos',
  'Ayia Napa': 'Ammochostos',
  Protaras: 'Ammochostos',
  Frenaros: 'Ammochostos',
  Achna: 'Ammochostos',
}

const cityOptions = Object.keys(cityDistrictMap)

const props = defineProps({
  rowData: {
    type: Object,
    required: true,
  },
})

const emits = defineEmits(['cancel'])

const { init } = useToast()
const { confirm } = useModal()
const servicesStore = useServiceStore()

const isVisible = ref(true)
const loading = ref(false)
const zoneName = ref('')
const postalCodes = ref<string[]>([])
const originalPostalCodes = ref<string[]>([])
const addedCodes = ref<string[]>([])
const removedCodes = ref<string[]>([])
const newPostalCode = ref('')
const meetingPoints = ref<any[]>([])

// The shop's own opening hours: sent only when changed (snapshot built by the
// same toPayload from the loaded zone), so a zone nobody edits is never touched.
const openingTimes = ref<ZoneOpeningTimes | null>(null)
// The last week set, so switching the hours off and on gives it back even
// after the editor was re-created by a loading state (save, meeting point).
const openingTimesLastWeek = ref<ZoneOpeningTimes['byDay'] | null>(null)
watch(openingTimes, (v) => {
  if (v) openingTimesLastWeek.value = JSON.parse(JSON.stringify(v.byDay))
})
const openingTimesSnapshot = ref('null')
let openingTimesLoaded = false
const openingTimesChanged = computed(() => JSON.stringify(toPayload(openingTimes.value)) !== openingTimesSnapshot.value)

// The shop's brand (an outlet with one menu per shop only, useShopMenus): sent
// only when changed (None after a brand sends null, which removes it), so a
// zone nobody edits, and every other outlet's zone, is never touched.
const { shopMenus } = useShopMenus()
const brandKey = ref(NO_BRAND)
const brandKeySnapshot = ref(NO_BRAND)
const brandChoices = ref(brandOptions())
let brandKeyLoaded = false
const brandKeyChanged = computed(() => shopMenus.value && brandKey.value !== brandKeySnapshot.value)

const showAddressesModal = ref(false)
const selectedPostalCode = ref('')

// Meeting point form state
const mpLoading = ref(false)
const editingMpIndex = ref<number | null>(null)
const showAddMpForm = ref(false)
const emptyMpForm = {
  designation: '',
  address: '',
  streetNo: '',
  aptNo: '',
  floor: '',
  streetName: '',
  district: '',
  city: '',
  postalCode: '',
}
const mpForm = ref({ ...emptyMpForm })

const mpDistrictOptions = computed(() => {
  const district = cityDistrictMap[mpForm.value.city]
  return district ? [district] : []
})

watch(
  () => mpForm.value.city,
  (city) => {
    mpForm.value.district = cityDistrictMap[city] ?? ''
  },
)

watch(isVisible, (val) => {
  if (!val) emits('cancel')
})

const url: any = import.meta.env.VITE_API_BASE_URL

async function fetchZoneDetails() {
  loading.value = true
  try {
    const response = await axios.get(`${url}/deliveryZone/${servicesStore.selectedRest}?id=${props.rowData._id}`)
    const zone = response.data.data[0]
    zoneName.value = zone.name || ''
    postalCodes.value = [...(zone.postalCodes || [])]
    originalPostalCodes.value = [...(zone.postalCodes || [])]
    meetingPoints.value = [...(zone.meetingPoints || [])]
    if (!openingTimesLoaded) {
      openingTimes.value = fromStored(zone.openingTimes)
      openingTimesSnapshot.value = JSON.stringify(toPayload(openingTimes.value))
      openingTimesLoaded = true
    }
    if (!brandKeyLoaded) {
      brandChoices.value = brandOptions(zone.brandKey)
      brandKey.value = typeof zone.brandKey === 'string' && zone.brandKey ? zone.brandKey : NO_BRAND
      brandKeySnapshot.value = brandKey.value
      brandKeyLoaded = true
    }
  } catch (error: any) {
    const message = error?.response?.data?.message || 'Failed to load delivery zone details'
    init({ message, color: 'danger' })
  } finally {
    loading.value = false
  }
}

fetchZoneDetails()

function openAddressesModal(code: string) {
  selectedPostalCode.value = code
  showAddressesModal.value = true
}

// --- Postal code functions ---
function addPostalCode() {
  const code = newPostalCode.value.trim()
  if (!code) return
  if (postalCodes.value.includes(code)) {
    init({ message: `Postal code "${code}" already exists`, color: 'warning' })
    return
  }
  postalCodes.value.push(code)
  const removedIndex = removedCodes.value.indexOf(code)
  if (removedIndex !== -1) {
    removedCodes.value.splice(removedIndex, 1)
  } else {
    addedCodes.value.push(code)
  }
  newPostalCode.value = ''
}

async function removePostalCode(index: number) {
  const code = postalCodes.value[index]

  const isConfirmed = await confirm({
    message: `Are you sure you want to remove postal code ${code}?`,
    title: 'Confirm Deletion',
    okText: 'Delete',
    cancelText: 'Cancel',
  })
  if (!isConfirmed) return

  postalCodes.value.splice(index, 1)
  const addedIndex = addedCodes.value.indexOf(code)
  if (addedIndex !== -1) {
    addedCodes.value.splice(addedIndex, 1)
  } else {
    removedCodes.value.push(code)
  }
}

// --- Meeting point functions ---
function startEditMp(index: number) {
  const mp = meetingPoints.value[index]
  editingMpIndex.value = index
  showAddMpForm.value = false
  mpForm.value = {
    designation: mp.designation || '',
    address: mp.address || '',
    streetNo: mp.streetNo || '',
    aptNo: mp.aptNo || '',
    floor: mp.floor || '',
    streetName: mp.streetName || '',
    district: mp.district || '',
    city: mp.city || '',
    postalCode: mp.postalCode || '',
  }
}

function cancelEditMp() {
  editingMpIndex.value = null
  mpForm.value = { ...emptyMpForm }
}

async function saveEditMp(mp: any) {
  mpLoading.value = true
  try {
    await axios.patch(`${url}/deliveryZones/${props.rowData._id}/meetingPoints/${mp._id}`, { ...mpForm.value })
    // Update the local meeting point data
    const idx = editingMpIndex.value!
    meetingPoints.value[idx] = { ...meetingPoints.value[idx], ...mpForm.value }
    editingMpIndex.value = null
    mpForm.value = { ...emptyMpForm }
    init({ message: 'Meeting point updated', color: 'success' })
  } catch (error: any) {
    const message = error?.response?.data?.message || 'Failed to update meeting point'
    init({ message, color: 'danger' })
  } finally {
    mpLoading.value = false
  }
}

async function deleteMeetingPoint(mp: any, index: number) {
  mpLoading.value = true
  try {
    await axios.delete(`${url}/deliveryZones/${props.rowData._id}/meetingPoints/${mp._id}`)
    meetingPoints.value.splice(index, 1)
    init({ message: 'Meeting point deleted', color: 'success' })
  } catch (error: any) {
    const message = error?.response?.data?.message || 'Failed to delete meeting point'
    init({ message, color: 'danger' })
  } finally {
    mpLoading.value = false
  }
}

function openAddMpForm() {
  editingMpIndex.value = null
  mpForm.value = { ...emptyMpForm }
  showAddMpForm.value = true
}

async function addMeetingPoint() {
  mpLoading.value = true
  try {
    await axios.post(`${url}/deliveryZones/${props.rowData._id}/meetingPoints`, { ...mpForm.value })
    // Re-fetch to get the new meeting point with its _id
    await fetchZoneDetails()
    showAddMpForm.value = false
    mpForm.value = { ...emptyMpForm }
    init({ message: 'Meeting point added', color: 'success' })
  } catch (error: any) {
    const message = error?.response?.data?.message || 'Failed to add meeting point'
    init({ message, color: 'danger' })
  } finally {
    mpLoading.value = false
  }
}

// The shop's brand as changed: PATCH {brandKey} (null = None, which removes it), then read back.
async function saveBrandKey() {
  const sent = brandKey.value === NO_BRAND ? null : brandKey.value
  await axios.patch(`${url}/deliveryZones/${props.rowData._id}`, { brandKey: sent })
  // Read back, like the hours: a backend without the field answers 200 but keeps nothing.
  const check = await axios.get(`${url}/deliveryZone/${servicesStore.selectedRest}?id=${props.rowData._id}`)
  const stored = check.data?.data?.[0]?.brandKey
  if ((typeof stored === 'string' && stored ? stored : null) !== sent) {
    throw new Error('The server did not keep the brand (is the backend up to date?)')
  }
  // Saved: a retry after a failure below must not send it again.
  brandKeySnapshot.value = brandKey.value
}

// --- Save (postal codes, then the shop's own opening hours when changed; a
// changed brand goes between the postal codes removed and those added) ---
async function save() {
  if (openingTimesChanged.value && openingTimes.value) {
    const problem = firstProblem(openingTimes.value)
    if (problem) {
      init({ message: `Not saved: ${problem}`, color: 'danger' })
      return
    }
  }
  loading.value = true
  try {
    // Brand changed (an outlet with one menu per shop only): the removed codes
    // go first, so the brand is checked against the codes the zone keeps, and
    // the added ones after it, so they are checked against the other shops
    // under the new brand (shops of different brands may share a code).
    if (brandKeyChanged.value) {
      if (removedCodes.value.length) {
        await axios.patch(`${url}/deliveryZones/${props.rowData._id}/postalCodes`, { remove: removedCodes.value })
        removedCodes.value = []
      }
      await saveBrandKey()
    }

    const postalPayload: any = {}
    if (addedCodes.value.length) postalPayload.add = addedCodes.value
    if (removedCodes.value.length) postalPayload.remove = removedCodes.value

    if (Object.keys(postalPayload).length) {
      await axios.patch(`${url}/deliveryZones/${props.rowData._id}/postalCodes`, postalPayload)
      // Saved: a retry after a failure below must not send them again.
      addedCodes.value = []
      removedCodes.value = []
    }

    if (openingTimesChanged.value) {
      // null removes the shop's own hours (never drop it from the body).
      const body = { openingTimes: toPayload(openingTimes.value) }
      await axios.patch(`${url}/deliveryZones/${props.rowData._id}`, body)
      // Read back: a backend without the field answers 200 but keeps nothing.
      const check = await axios.get(`${url}/deliveryZone/${servicesStore.selectedRest}?id=${props.rowData._id}`)
      const stored = JSON.stringify(toPayload(fromStored(check.data?.data?.[0]?.openingTimes)))
      if (stored !== JSON.stringify(body.openingTimes)) {
        throw new Error('The server did not keep the opening hours (is the backend up to date?)')
      }
      openingTimesSnapshot.value = stored
    }

    init({ message: 'Delivery zone updated successfully', color: 'success' })
    isVisible.value = false
  } catch (error: any) {
    const message = error?.response?.data?.message || error?.message || 'Failed to update delivery zone'
    init({ message, color: 'danger' })
  } finally {
    loading.value = false
  }
}

// --- Delete Delivery Zone ---
async function deleteZone() {
  const isConfirmed = await confirm({
    message: `Are you sure you want to delete the "${zoneName.value}" delivery zone?`,
    title: 'Delete Delivery Zone',
    okText: 'Delete',
    cancelText: 'Cancel',
    size: 'medium',
  })

  if (!isConfirmed) return

  loading.value = true
  try {
    await axios.delete(`${url}/deliveryZones/${props.rowData._id}`)
    init({ message: 'Delivery zone deleted successfully', color: 'success' })
    isVisible.value = false
  } catch (error: any) {
    const message = error?.response?.data?.message || 'Failed to delete delivery zone'
    init({ message, color: 'danger' })
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.meeting-point-card {
  border: 1px solid var(--va-background-border);
  border-radius: 8px;
}
</style>
