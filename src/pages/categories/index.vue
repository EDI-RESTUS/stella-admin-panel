<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useToast } from 'vuestic-ui'
import { useRoute } from 'vue-router'
import CategoriesTable from './widgets/CategoriesTable.vue'
import { useCategoryStore } from '../../stores/categories'
import { useServiceStore } from '@/stores/services'
import EditCategoryModal from './modals/EditCategoryModal.vue'
import ImportCategoryModal from './modals/ImportCategoryModal.vue'
import axios from 'axios'
import { fetchShopZones, useShopMenus, type ShopZonesStatus } from '@/composables/useShopMenus'
const isEditCategoryModalOpen = ref(false)
const categoriesStore = useCategoryStore()
const { init } = useToast()
const serviceStore = useServiceStore()
const items = ref([])
const sortBy = ref('name')
const sortOrder = ref('asc')
const selectedCategory = ref('')
const isLoading = ref(true)
const route = useRoute()

const getCategories = (outletId) => {
  isLoading.value = true
  items.value = []
  categoriesStore.getAll(outletId, sortBy.value, sortOrder.value).then(() => {
    items.value = categoriesStore.items.map((item) => ({
      editCode: false,
      editName: false,
      editDescription: false,
      editArea: false,
      editSchedule: false,
      _id: item._id || '',
      name: item.name || '',
      wCode: item.code || '',
      schedule: item.schedule || { selected: '' },
      ...item,
    }))
    isLoading.value = false
  })
}

function updateSortBy(payload) {
  sortBy.value = payload
  if (payload === 'wCode') return
  getCategories(serviceStore.selectedRest)
}
function updateSortOrder(payload) {
  sortOrder.value = payload
  if (sortBy.value === 'wCode') return
  getCategories(serviceStore.selectedRest)
}

const displayedItems = computed(() => {
  if (sortBy.value !== 'wCode') return items.value
  const dir = sortOrder.value === 'desc' ? -1 : 1
  return [...items.value].sort((a: any, b: any) => {
    const na = Number(a.wCode)
    const nb = Number(b.wCode)
    const aNum = Number.isFinite(na)
    const bNum = Number.isFinite(nb)
    if (aNum && bNum) return (na - nb) * dir
    if (aNum) return -1 * dir
    if (bNum) return 1 * dir
    return String(a.wCode ?? '').localeCompare(String(b.wCode ?? '')) * dir
  })
})

const updateCategory = (payload) => {
  isEditCategoryModalOpen.value = true
  selectedCategory.value = payload
}

const updateCategoryDirectly = (payload) => {
  const data = { ...payload, outletId: serviceStore.selectedRest }
  delete data._id // it's in the URL; never part of the update body
  const url: any = import.meta.env.VITE_API_BASE_URL
  axios
    .patch(`${url}/menuCategories/${payload._id}`, data)
    .then(() => {
      getCategories(serviceStore.selectedRest)
      init({ message: "You've successfully updated", color: 'success' })
    })
    .catch((err) => {
      // Refetch reverts the optimistic switch; the toast must survive any
      // error shape (network failures have no response body at all).
      getCategories(serviceStore.selectedRest)
      init({
        message: err?.response?.data?.error || err?.response?.data?.message || 'Failed to update category',
        color: 'danger',
      })
    })
}

watch(
  () => serviceStore.selectedRest,
  (newId) => {
    if (newId) {
      getCategories(serviceStore.selectedRest)
    }
  },
  { immediate: true },
)

// One menu per shop (useShopMenus): the outlet's shops, for the form's Shops
// select and the list's Shops column. Loaded for such an outlet only, so every
// other outlet's page sends exactly the requests it always did.
const { shopMenus } = useShopMenus()
const shopZones = ref<any[]>([])
// Where the shops are: 'loading' until they are in, then 'ready' (a category's
// shop id the outlet no longer has is then an unknown shop), or 'failed'.
const shopZonesStatus = ref<ShopZonesStatus>('loading')
let shopZonesLoad = 0
const loadShopZones = async () => {
  const outletId = serviceStore.selectedRest
  const load = ++shopZonesLoad
  shopZones.value = []
  shopZonesStatus.value = 'loading'
  if (!shopMenus.value || !outletId) return
  try {
    const zones = await fetchShopZones(outletId)
    // Only the latest load counts: a late answer (another outlet picked since) is dropped.
    if (load !== shopZonesLoad) return
    shopZones.value = zones
    shopZonesStatus.value = 'ready'
  } catch (err) {
    if (load !== shopZonesLoad) return
    shopZonesStatus.value = 'failed'
    init({ message: 'Failed to load the shops (delivery zones)', color: 'danger' })
  }
}
watch([() => serviceStore.selectedRest, shopMenus], loadShopZones, { immediate: true })

async function deleteCategory(payload) {
  const data = {
    id: payload._id,
  }
  categoriesStore
    .deleteCategory(data)
    .then((response) => {
      init({
        message: "You've successfully deleted Category",
        color: 'success',
      })
      getCategories(serviceStore.selectedRest)
    })
    .catch((err) => {
      init({
        message: err.response.data,
        color: 'error',
      })
    })
}

const closeImportCategoryModal = () => {
  isImportCategoryModalOpen.value = false
  getCategories(serviceStore.selectedRest)
}

const isImportCategoryModalOpen = ref(false)
</script>

<template>
  <div>
    <!-- <div class="flex items-center justify-between">
    <h1 class="page-title font-bold">Categories</h1>
    <div class="flex gap-2">
      <VaButton color="primary" size="small" @click="isImportCategoryModalOpen = true"> Import</VaButton>
      <VaButton size="small" color="primary" @click="isEditCategoryModalOpen = true"> Add Category </VaButton>
    </div>
  </div> -->

    <VaCard class="mt-4">
      <VaCardContent>
        <CategoriesTable
          :items="displayedItems"
          :loading="isLoading"
          :sort-by="sortBy"
          :sort-order="sortOrder"
          :shop-menus="shopMenus"
          :shop-zones="shopZones"
          :shop-zones-status="shopZonesStatus"
          @sortBy="updateSortBy"
          @sortingOrder="updateSortOrder"
          @deleteCategory="deleteCategory"
          @updateCategoryModal="updateCategory"
          @updateCategory="updateCategoryDirectly"
          @addCategory="isEditCategoryModalOpen = true"
          @importCategory="isImportCategoryModalOpen = true"
        />
      </VaCardContent>
    </VaCard>

    <EditCategoryModal
      v-if="isEditCategoryModalOpen"
      :selected-category="selectedCategory"
      :shop-menus="shopMenus"
      :shop-zones="shopZones"
      :shop-zones-status="shopZonesStatus"
      @cancel="(isEditCategoryModalOpen = false), (selectedCategory = ''), getCategories(serviceStore.selectedRest)"
    />
    <ImportCategoryModal v-if="isImportCategoryModalOpen" @cancel="closeImportCategoryModal" />
  </div>
</template>
