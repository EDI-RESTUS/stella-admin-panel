<script setup lang="ts">
import { defineVaDataTableColumns, useModal, useToast } from 'vuestic-ui'
import { useRouter } from 'vue-router'
import { ref, toRef, computed } from 'vue'
import { useServiceStore } from '@/stores/services'
import { useUsersStore } from '@/stores/users'
import PostCodeModal from '../modals/PostCodeModal.vue'
import EditDeliveryZoneModal from '../modals/EditDeliveryZoneModal.vue'
import { summary as hoursSummary } from '@/services/openingTimes'
import { brandLabel, useShopMenus } from '@/composables/useShopMenus'
import axios from 'axios'

const usersStore = useUsersStore()
const isSupervisor = computed(() => (usersStore.userDetails as any)?.role === 'supervisor')

// Supervisor is permitted to change the D/T checkboxes in the CC and WEB
// columns and the Delivery/Takeaway Promise Time cells. Every other inline
// edit trigger routes through this guard so the row can't flip into edit mode
// when the current user is a supervisor.
const tryEdit = (cb: () => void) => {
  if (isSupervisor.value) return
  cb()
}
const emits = defineEmits(['getDeliveryZones', 'openModal'])
const props = defineProps({
  items: {
    type: Array,
    required: true,
  },
  loading: { type: Boolean, default: false },
})
const { confirm } = useModal()
const { init } = useToast()
const router = useRouter()
const servicesStore = useServiceStore()
const columns = defineVaDataTableColumns([
  { label: 'Service Zone', key: 'serviceZoneId', sortable: false },
  { label: 'Delivery Zone', key: 'name', sortable: false },
  { label: 'Postcode', key: 'postalCodes', sortable: false },
  { label: 'Delivery Charges', key: 'deliveryCharge', sortable: false },
  { label: 'Future Order Time', key: 'futureOrderPromiseTime' },
  { label: 'Delivery Promise Time', key: 'deliveryPromiseTime' },
  { label: 'Takeaway Promise Time', key: 'takeawayPromiseTime' },
  { label: 'Terminal Number', key: 'terminalNumber' },
  { label: 'Sales Doc Type', key: 'posSaleDocumentTypeCode', sortable: false },
  { label: 'CC From - To', key: 'ccFromTable' },
  { label: 'Web From - To', key: 'webFromTable' },
  { label: 'Active', key: 'isActive', sortable: false },
  { label: 'Actions', key: 'actions', sortable: false },
])
// One menu per shop (useShopMenus): the shop's brand, a column (after the
// name) of such an outlet only; every other outlet's table is as before.
const { shopMenus } = useShopMenus()
const tableColumns = computed(() => {
  if (!shopMenus.value) return columns
  const at = columns.findIndex((c) => c.key === 'name') + 1
  return [...columns.slice(0, at), { label: 'Brand', key: 'brandKey', sortable: false }, ...columns.slice(at)]
})
const rowBrand = (row: any) => brandLabel(row?.brandKey)

const IsActive = ref(true)

const showPostcodeModal = ref(false)
const selectedRowData = ref('')

const showEditModal = ref(false)
const editRowData = ref(null)

function openPostcodeModal(rowData) {
  selectedRowData.value = rowData
  showPostcodeModal.value = true
}

async function updateData(rowData) {
  const url = import.meta.env.VITE_API_BASE_URL
  const data = {
    isActive: rowData.isActive,
    serviceZoneId: rowData.serviceZoneId,
    name: rowData.name,
    isDeleted: rowData.isDeleted,
    deliveryCharge: rowData.deliveryCharge,
    terminalNumber: rowData.terminalNumber,
    // Retail POS (outlet in "Sales documents" mode): this shop's Winmax sales
    // document type, e.g. IR4. Empty = the outlet's default.
    posSaleDocumentTypeCode: (rowData.posSaleDocumentTypeCode || '').trim(),
    futureOrderPromiseTime: rowData.futureOrderPromiseTime,
    deliveryPromiseTime: rowData.deliveryPromiseTime,
    takeawayPromiseTime: rowData.takeawayPromiseTime,
    ccFromTable: rowData.ccFromTable,
    ccToTable: rowData.ccToTable,
    webFromTable: rowData.webFromTable,
    webToTable: rowData.webToTable,
    availability: rowData.availability,
  }
  await axios
    .patch(`${url}/deliveryZones/${rowData._id}`, data)
    .then(() => {
      init({ message: "You've successfully updated a delivery zone", color: 'success' })
      emits('getDeliveryZones')
    })
    .catch((err) => {
      init({ message: err.response.data.error, color: 'danger' })
    })
}

async function validateAndUpdateCC(rowData) {
  if (rowData._ccUpdating) return
  rowData._ccUpdating = true

  const from = Number(rowData.ccFromTable)
  const to = Number(rowData.ccToTable)

  if (!rowData.ccFromTable || rowData.ccToTable === '' || to > from) {
    rowData.ccError = ''
    await updateData(rowData)
    rowData.editCC = false
  } else {
    rowData.ccError = 'CC To must be greater than CC From'
  }

  setTimeout(() => {
    rowData._ccUpdating = false
  }, 300)
}

async function validateAndUpdateWeb(rowData) {
  if (rowData._webUpdating) return
  rowData._webUpdating = true

  const from = Number(rowData.webFromTable)
  const to = Number(rowData.webToTable)

  if (!rowData.webFromTable || rowData.webToTable === '' || to > from) {
    rowData.webError = ''
    await updateData(rowData)
    rowData.editWeb = false
  } else {
    rowData.webError = 'Web To must be greater than Web From'
  }

  setTimeout(() => {
    rowData._webUpdating = false
  }, 300)
}

const onButtonDeliveryDelete = async (payload) => {
  const result = await confirm({
    message: 'Are you sure you want to see delete this Delivery zone?',
    okText: 'Yes',
    cancelText: 'No',
    size: 'medium',
    title: 'Delete Zone',
  })
  if (result) {
    deleteDelivery(payload)
  }
}

function hidePostalCodeModal() {
  showPostcodeModal.value = false
  selectedRowData.value = ''
  setTimeout(() => {
    emits('getDeliveryZones')
  }, 1000)
}

function openEditModal(rowData) {
  editRowData.value = rowData
  showEditModal.value = true
}

function hideEditModal() {
  showEditModal.value = false
  editRowData.value = null
  setTimeout(() => {
    emits('getDeliveryZones')
  }, 1000)
}

async function deleteDelivery(payload) {
  const url = import.meta.env.VITE_API_BASE_URL
  try {
    await axios.delete(`${url}/deliveryZones/${payload._id}`)
    init({ message: "You've successfully deleted a delivery zone", color: 'success' })
    emits('getDeliveryZones')
  } catch (err: any) {
    init({ message: err.response?.data?.message || 'Failed to delete delivery zone', color: 'danger' })
  }
}

const items = toRef(props, 'items')
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-4">
      <h1 class="page-title">Delivery Zones</h1>
      <div class="flex gap-2">
        <VaButton v-if="!isSupervisor" size="small" color="primary" @click="emits('openModal')"
          >Add Delivery Zone</VaButton
        >
      </div>
    </div>
    <VaDataTable
      :columns="tableColumns"
      :items="items"
      :loading="$props.loading"
      :style="{
        '--va-data-table-height': '710px',
        '--va-data-table-thead-background': 'var(--va-background-element)',
        '--va-data-table-thead-color': '#2C82E0',
      }"
      sticky-header
    >
      <template #cell(postalCodes)="{ rowData }">
        <div
          v-if="!rowData.postalCodes.length"
          class="min-h-[24px]"
          :class="{ 'cursor-pointer': !isSupervisor }"
          @click="tryEdit(() => openPostcodeModal(rowData))"
        ></div>
        <div class="flex gap-1 flex-wrap">
          <template v-if="rowData.postalCodes.length <= 2">
            <VaBadge
              v-for="postCode in rowData.postalCodes"
              :key="postCode"
              color="#B3D943"
              size="small"
              :class="{ 'cursor-pointer': !isSupervisor }"
              :text="postCode"
              @click="tryEdit(() => openPostcodeModal(rowData))"
            />
          </template>
          <template v-else>
            <VaBadge
              v-for="postCode in rowData.postalCodes.slice(0, 2)"
              :key="postCode"
              color="#B3D943"
              size="small"
              :class="{ 'cursor-pointer': !isSupervisor }"
              :text="postCode"
              @click="tryEdit(() => openPostcodeModal(rowData))"
            />
            <VaBadge
              :text="`+${rowData.postalCodes.length - 2} more`"
              color="#B3D943"
              :class="{ 'cursor-pointer': !isSupervisor }"
              @click="tryEdit(() => openPostcodeModal(rowData))"
            />
          </template>
        </div>
      </template>
      <template #cell(isActive)="{ rowData }">
        <div class="table-cell-content">
          <VaCheckbox
            v-model="rowData.isActive"
            size="small"
            :disabled="isSupervisor"
            @click="isSupervisor ? null : updateData(rowData)"
          />
        </div>
      </template>
      <template #cell(serviceZoneId)="{ rowData }">
        <div class="max-w-[120px] ellipsis" @click="tryEdit(() => (rowData.editServiceZoneId = true))">
          <input
            v-if="rowData.editServiceZoneId"
            v-model="rowData.serviceZoneId"
            class="w-full p-1 border rounded"
            type="number"
            @change="updateData(rowData), (rowData.editServiceZoneId = false)"
          />
          <span v-else-if="rowData.serviceZoneId">
            {{ rowData.serviceZoneId }}
          </span>
          <span v-else>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
        </div>
      </template>
      <template #cell(name)="{ rowData }">
        <div class="table-cell-content">
          <div v-if="!rowData.editName" @click="tryEdit(() => (rowData.editName = true))">{{ rowData.name }}</div>
          <input
            v-else
            v-model="rowData.name"
            class="w-1/2 p-1 border rounded"
            type="text"
            @change="updateData(rowData)"
          />
          <!-- The shop's own opening hours (only zones that have them). -->
          <div
            v-if="hoursSummary(rowData.openingTimes)"
            class="text-xs va-text-secondary mt-1"
            title="Own opening hours (Cyprus time) — edit them with the edit button"
          >
            {{ hoursSummary(rowData.openingTimes) }}
          </div>
        </div>
      </template>
      <!-- The shop's brand (column of an outlet with one menu per shop only). -->
      <template #cell(brandKey)="{ rowData }">
        <div class="table-cell-content" title="The shop's brand — change it with the edit button">
          <VaBadge v-if="rowBrand(rowData)" :text="rowBrand(rowData)" color="info" />
          <span v-else class="text-gray-400">None</span>
        </div>
      </template>
      <template #cell(deliveryCharge)="{ rowData }">
        <div class="max-w-[120px] ellipsis" @click="tryEdit(() => (rowData.editDeliveryCharge = true))">
          <input
            v-if="rowData.editDeliveryCharge"
            v-model="rowData.deliveryCharge"
            class="w-full p-1 border rounded"
            type="number"
            @change="updateData(rowData), (rowData.editDeliveryCharge = false)"
          />
          <span v-else-if="parseFloat(rowData.deliveryCharge)">
            €{{ parseFloat(rowData.deliveryCharge).toFixed(2) }}
          </span>
          <span v-else>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
        </div>
      </template>
      <template #cell(futureOrderPromiseTime)="{ rowData }">
        <div class="max-w-[120px] ellipsis" @click="tryEdit(() => (rowData.editFutureOrderPromiseTime = true))">
          <input
            v-if="rowData.editFutureOrderPromiseTime"
            v-model="rowData.futureOrderPromiseTime"
            class="w-full p-1 border rounded"
            type="number"
            @change="updateData(rowData), (rowData.editFutureOrderPromiseTime = false)"
          />
          <span v-else-if="rowData.futureOrderPromiseTime">
            {{ rowData.futureOrderPromiseTime }}
          </span>
          <span v-else>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
        </div>
      </template>
      <template #cell(deliveryPromiseTime)="{ rowData }">
        <div class="max-w-[120px] ellipsis cursor-pointer" @click="rowData.editDeliveryPromiseTime = true">
          <input
            v-if="rowData.editDeliveryPromiseTime"
            v-model="rowData.deliveryPromiseTime"
            class="w-full p-1 border rounded"
            type="number"
            @change="updateData(rowData), (rowData.editDeliveryPromiseTime = false)"
          />
          <span v-else-if="rowData.deliveryPromiseTime">
            {{ rowData.deliveryPromiseTime }}
          </span>
          <span v-else>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
        </div>
      </template>
      <template #cell(takeawayPromiseTime)="{ rowData }">
        <div class="max-w-[120px] ellipsis cursor-pointer" @click="rowData.editTakeawayPromiseTime = true">
          <input
            v-if="rowData.editTakeawayPromiseTime"
            v-model="rowData.takeawayPromiseTime"
            class="w-full p-1 border rounded"
            type="number"
            @change="updateData(rowData), (rowData.editTakeawayPromiseTime = false)"
          />
          <span v-else-if="rowData.takeawayPromiseTime">
            {{ rowData.takeawayPromiseTime }}
          </span>
          <span v-else>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
        </div>
      </template>
      <template #cell(terminalNumber)="{ rowData }">
        <div class="table-cell-content">
          <div v-if="!rowData.editTerminalNumber" @click="tryEdit(() => (rowData.editTerminalNumber = true))">
            {{ rowData.terminalNumber }}
          </div>
          <input
            v-else
            v-model="rowData.terminalNumber"
            class="w-1/2 p-1 border rounded"
            type="number"
            @change="updateData(rowData)"
          />
        </div>
      </template>
      <template #cell(posSaleDocumentTypeCode)="{ rowData }">
        <div class="table-cell-content">
          <div
            v-if="!rowData.editPosSaleDocumentTypeCode"
            :class="{ 'cursor-pointer': !isSupervisor }"
            title="Winmax sales document type for this shop (retail POS outlets in 'Sales documents' mode), e.g. IR4. Empty = outlet default."
            @click="tryEdit(() => (rowData.editPosSaleDocumentTypeCode = true))"
          >
            <span v-if="rowData.posSaleDocumentTypeCode">{{ rowData.posSaleDocumentTypeCode }}</span>
            <span v-else class="text-gray-400">default</span>
          </div>
          <input
            v-else
            v-model="rowData.posSaleDocumentTypeCode"
            class="w-[80px] p-1 border rounded"
            type="text"
            placeholder="e.g. IR4"
            @blur="updateData(rowData), (rowData.editPosSaleDocumentTypeCode = false)"
            @keyup.enter="updateData(rowData), (rowData.editPosSaleDocumentTypeCode = false)"
          />
        </div>
      </template>
      <template #cell(ccFromTable)="{ rowData }">
        <div class="table-cell-content flex items-center gap-1">
          <div v-if="rowData.availability" class="flex flex-col gap-1">
            <div class="flex items-center" title="Delivery">
              <span class="text-[10px] text-gray-500 mr-1">D</span>
              <VaCheckbox
                v-if="rowData.availability.delivery"
                v-model="rowData.availability.delivery.cc"
                size="small"
                @update:modelValue="updateData(rowData)"
              />
            </div>
            <div class="flex items-center" title="Takeaway">
              <span class="text-[10px] text-gray-500 mr-1">T</span>
              <VaCheckbox
                v-if="rowData.availability.takeaway"
                v-model="rowData.availability.takeaway.cc"
                size="small"
                @update:modelValue="updateData(rowData)"
              />
            </div>
          </div>

          <template v-if="rowData.editCC">
            <input
              v-model="rowData.ccFromTable"
              class="w-[60px] p-1 border rounded mr-1"
              type="number"
              @blur="validateAndUpdateCC(rowData)"
              @keyup.enter="validateAndUpdateCC(rowData)"
            />
            <span>-</span>
            <input
              v-model="rowData.ccToTable"
              class="w-[60px] p-1 border rounded mx-1"
              type="number"
              @blur="validateAndUpdateCC(rowData)"
              @keyup.enter="validateAndUpdateCC(rowData)"
            />

            <div v-if="rowData.ccError" class="text-red-500 text-sm mt-1">
              {{ rowData.ccError }}
            </div>
          </template>
          <div
            v-else
            class="ml-2"
            :class="{ 'cursor-pointer': !isSupervisor }"
            @click="tryEdit(() => (rowData.editCC = true))"
          >
            {{ rowData.ccFromTable }} - {{ rowData.ccToTable }}
          </div>
        </div>
      </template>

      <template #cell(webFromTable)="{ rowData }">
        <div class="table-cell-content flex items-center gap-1">
          <div v-if="rowData.availability" class="flex flex-col gap-1">
            <div class="flex items-center" title="Delivery">
              <span class="text-[10px] text-gray-500 mr-1">D</span>
              <VaCheckbox
                v-if="rowData.availability.delivery"
                v-model="rowData.availability.delivery.web"
                size="small"
                @update:modelValue="updateData(rowData)"
              />
            </div>
            <div class="flex items-center" title="Takeaway">
              <span class="text-[10px] text-gray-500 mr-1">T</span>
              <VaCheckbox
                v-if="rowData.availability.takeaway"
                v-model="rowData.availability.takeaway.web"
                size="small"
                @update:modelValue="updateData(rowData)"
              />
            </div>
          </div>
          <template v-if="rowData.editWeb">
            <input
              v-model="rowData.webFromTable"
              class="w-[60px] p-1 border rounded mr-1"
              type="number"
              @blur="validateAndUpdateWeb(rowData)"
              @keyup.enter="validateAndUpdateWeb(rowData)"
            />
            <span>-</span>
            <input
              v-model="rowData.webToTable"
              class="w-[60px] p-1 border rounded mx-1"
              type="number"
              @blur="validateAndUpdateWeb(rowData)"
              @keyup.enter="validateAndUpdateWeb(rowData)"
            />
            <div v-if="rowData.webError" class="text-red-500 text-sm mt-1">
              {{ rowData.webError }}
            </div>
          </template>
          <div
            v-else
            class="ml-2"
            :class="{ 'cursor-pointer': !isSupervisor }"
            @click="tryEdit(() => (rowData.editWeb = true))"
          >
            {{ rowData.webFromTable }} - {{ rowData.webToTable }}
          </div>
        </div>
      </template>

      <template #cell(actions)="{ rowData }">
        <div v-if="!isSupervisor" class="flex gap-2 justify-end">
          <VaButton preset="primary" size="small" color="primary" icon="mso-edit" @click="openEditModal(rowData)" />
          <VaButton
            preset="primary"
            size="small"
            color="danger"
            icon="mso-delete"
            @click="onButtonDeliveryDelete(rowData)"
          />
        </div>
      </template>
    </VaDataTable>
  </div>
  <PostCodeModal v-if="showPostcodeModal" :row-data="selectedRowData" @cancel="hidePostalCodeModal" />
  <EditDeliveryZoneModal v-if="showEditModal" :row-data="editRowData" @cancel="hideEditModal" />
</template>

<style lang="scss" scoped>
.notification-dropdown {
  cursor: pointer;

  .notification-dropdown__icon {
    position: relative;
    display: flex;
    align-items: center;
  }
  .va-dropdown__anchor {
    display: inline-block;
  }
}
.va-data-table {
  ::v-deep(.va-data-table__table-tr) {
    border-bottom: 1px solid var(--va-background-border);
  }
}
::v-deep(.va-data-table__table thead th:last-child) {
  text-align: right !important;
}
</style>
