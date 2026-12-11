<template>
  <VaModal
    class="big-form"
    :mobile-fullscreen="false"
    size="large"
    hide-default-actions
    model-value
    close-button
    @update:modelValue="emits('cancel')"
  >
    <template #header>
      <h1 class="sticky va-h6 mb-4">{{ titleName }}</h1>
    </template>
    <VaForm ref="form" @submit.prevent="submit">
      <div class="flex items-center gap-x-10 mb-2">
        <VaInput v-model="formData.code" class="mb-1 max-w-[150px]" label="Code" placeholder="Code" type="text" />
        <div class="flex flex-col gap-2">
          <div v-for="lang in supportedLanguages" :key="lang + 'name'">
            <VaInput
              v-model="formData.name[lang]"
              :label="`Name (${lang.toUpperCase()})`"
              placeholder="Name"
              type="text"
              class="mb-1 max-w-[230px]"
            />
          </div>
        </div>

        <VaSelect
          id="categories"
          v-model="formData.categories"
          label="Category"
          :options="categories"
          :multiple="true"
          value-by="value"
          class="mb-1 max-w-[230px]"
        />
        <VaSelect
          id="sub_categories"
          v-model="formData.subCategories"
          label="Sub-Category"
          :options="subCategories"
          :multiple="true"
          value-by="value"
          class="mb-1 max-w-[230px]"
        />
      </div>
      <div class="flex items-center gap-x-10">
        <VaInput v-model="formData.price" label="Price" placeholder="Price" type="number" class="mb-1 max-w-[200px]" />
        <VaSelect
          id="options"
          v-model="formData.articlesOptionsGroupIds"
          label="Options"
          :options="optionGroupOptions"
          :multiple="true"
          value-by="value"
          class="mb-1 max-w-[200px]"
        />
        <VaSelect
          id="allergens"
          v-model="formData.allergenIds"
          label="Allergens"
          :options="allergenOptions"
          :multiple="true"
          value-by="id"
          class="mb-1 max-w-[200px]"
          max-height="300px"
        />
      </div>
      <div class="flex items-center gap-x-10 mb-2">
        <VaCheckbox
          v-model="formData.isOfferOnly"
          label="Offer-only (hidden from menu, used in offers/gifts)"
        />
      </div>
      <div class="flex-1">
        <div v-for="lang in supportedLanguages" :key="lang + 'desc'" class="mb-2">
          <VaTextarea
            v-model="formData.description[lang]"
            :label="`Description (${lang.toUpperCase()})`"
            placeholder="Description"
            type="textarea"
            :min-rows="2"
            :max-rows="4"
            class="mb-1 w-full"
          />
        </div>
      </div>
      <div class="flex-1">
        <label
          class="va-input-label va-input-wrapper__label va-input-wrapper__label--outer mt-2"
          style="color: var(--va-primary)"
          >Image</label
        >
        <FileUpload
          :selected-rest="selectedRest"
          @uploadSuccess="(data) => ((formData.imageUrl = data.url), (formData.assetId = data._id))"
        ></FileUpload>
        <div class="flex items-center">
          <img v-if="formData.imageUrl" :src="formData.imageUrl" alt="Image" class="w-32 h-32 mt-2" />
          <VaButton
            v-if="formData.assetId"
            preset="primary"
            size="medium"
            color="danger"
            icon="mso-delete"
            class="ml-2 h-12 w-12"
            @click="deleteAsset"
          />
        </div>
        <!-- The item's 16:9 banner picture, shown large when a customer opens
             the item (apps / websites); the menu cards keep the Image above. -->
        <label
          class="va-input-label va-input-wrapper__label va-input-wrapper__label--outer mt-4"
          style="color: var(--va-primary)"
          >Banner picture (16:9, shown when the item is opened)</label
        >
        <FileUpload
          :selected-rest="selectedRest"
          @uploadSuccess="(data) => (formData.bannerImageUrl = data.url)"
        ></FileUpload>
        <div class="flex items-center">
          <img
            v-if="formData.bannerImageUrl"
            :src="formData.bannerImageUrl"
            alt="Banner picture"
            class="mt-2"
            style="width: 14rem; height: 7.875rem; object-fit: cover"
          />
          <VaButton
            v-if="formData.bannerImageUrl"
            preset="primary"
            size="medium"
            color="danger"
            icon="mso-delete"
            class="ml-2 h-12 w-12"
            @click="formData.bannerImageUrl = ''"
          />
        </div>
      </div>
    </VaForm>
    <template #footer>
      <div class="flex md:justify-end md:space-x-4">
        <VaButton class="mb-4 md:mb-0" type="submit" @click="submit">{{ titleName }}</VaButton>
      </div>
    </template>
  </VaModal>
</template>
<script lang="ts" setup>
import { computed, ref, onMounted } from 'vue'
import axios from 'axios'
import { validators } from '@/services/utils'
import { useSubCategoriesStore } from '@/stores/subCategories'
import { useServiceStore } from '@/stores/services'
import { useCategoryStore } from '@/stores/categories'
import { useToast } from 'vuestic-ui'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  selectedCategory: {
    type: Object,
    default: null,
  },
})

const emits = defineEmits(['cancel', 'submit'])

const servicesStore = useServiceStore()
const categoryStore = useCategoryStore()
const { init } = useToast()

const categories = ref<any[]>([])
const formData = ref({
  name: {} as Record<string, string>,
  code: '',
  isDeleted: false,
  price: 0,
  categories: [] as string[],
  isActive: true,
  isOfferOnly: false,
  description: {} as Record<string, string>,
  allergenIds: [],
  imageUrl: '',
  inStock: true,
  outletId: '',
  subCategories: [] as string[],
  articlesOptionsGroupIds: [] as string[],
  assetId: '',
  bannerImageUrl: '',
  _id: '',
})

const optionGroupOptions = ref<{ text: string; value: string }[]>([])
const existingOptionGroups = ref<Record<string, any>>({})

function validate() {
  if (Object.keys(formData.value.name).length === 0) {
    init({ message: 'Name is required', color: 'danger' })
    return false
  }
  if (!formData.value.price && formData.value.price !== 0) {
    init({ message: 'Price is required', color: 'danger' })
    return false
  }
  if (formData.value.categories.length === 0) {
    init({ message: 'Category is required', color: 'danger' })
    return false
  }
  return true
}

const supportedLanguages = ref<string[]>([])
const defaultLanguage = ref('en')

const { locale } = useI18n()

const getLocalizedValue = (value: any) => {
  if (!value) return ''
  if (typeof value === 'string') return value
  return value[locale.value] || value['en'] || Object.values(value)[0] || ''
}

const getOutletDetails = async () => {
  try {
    const response = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/outlets/${servicesStore.selectedRest}`)
    if (response.data?.supportedLanguages?.length) {
      supportedLanguages.value = response.data.supportedLanguages
    } else {
      supportedLanguages.value = ['en']
    }
    if (response.data?.defaultLanguage) {
      defaultLanguage.value = response.data.defaultLanguage
    }
  } catch (error) {
    console.error('Failed to fetch outlet details', error)
    supportedLanguages.value = ['en']
  }
}

if (props.selectedCategory) {
  const existingGroups = Array.isArray(props.selectedCategory.articlesOptionsGroup)
    ? props.selectedCategory.articlesOptionsGroup
    : []
  const existingGroupIds = existingGroups
    .map((g: any) => String(g?.id || g?._id || ''))
    .filter((id: string) => !!id)
  existingGroups.forEach((g: any) => {
    const id = String(g?.id || g?._id || '')
    if (id) existingOptionGroups.value[id] = g
  })

  formData.value = {
    ...formData.value,
    ...props.selectedCategory,
    name:
      typeof props.selectedCategory.name === 'string'
        ? { [defaultLanguage.value]: props.selectedCategory.name }
        : { ...props.selectedCategory.name },
    description:
      typeof props.selectedCategory.description === 'string'
        ? { [defaultLanguage.value]: props.selectedCategory.description }
        : { ...props.selectedCategory.description },
    categories: props.selectedCategory.categories.map((e) => e.wCode),
    subCategories: props.selectedCategory.subCategories.map((e) => e.wCode),
    articlesOptionsGroupIds: existingGroupIds,
    assetId: props.selectedCategory.assetId ? props.selectedCategory.assetId._id : null,
  }
}

async function getOptionGroups() {
  if (!servicesStore.selectedRest) return
  try {
    const response = await axios.get(
      `${import.meta.env.VITE_API_BASE_URL}/articles-options-groups?limit=500&page=1&outletId=${encodeURIComponent(
        servicesStore.selectedRest,
      )}&isActive=true&rawName=true`,
    )
    const raw = response.data
    const items = Array.isArray(raw) ? raw : raw.items || raw.result || []
    optionGroupOptions.value = items
      .map((g: any) => {
        // Show internalName so back-office users see the staff-facing label.
        // Fall back to the localized name if internalName isn't set so the
        // dropdown never goes blank.
        const internal = typeof g.internalName === 'string' ? g.internalName.trim() : ''
        return {
          text: internal || getLocalizedValue(g.name),
          value: String(g._id),
        }
      })
      .filter((o: { text: string; value: string }) => !!o.value)
      .sort((a: { text: string }, b: { text: string }) =>
        a.text.localeCompare(b.text, undefined, { sensitivity: 'base' }),
      )
  } catch (err) {
    console.error('Failed to fetch option groups', err)
  }
}

onMounted(() => {
  getOutletDetails()
  getOptionGroups()
})

const selectedRest = computed(() => servicesStore.selectedRest)
categoryStore.getAll(servicesStore.selectedRest).then((response) => {
  categories.value = response.map((e) => {
    return {
      ...e,
      text: getLocalizedValue(e.name),
      value: e.wCode,
    }
  })

  // Refined Logic:
  // Since the article object often only contains { id: "..." } or just "idstring" in its categories array,
  // we must find the corresponding category in the loaded list and extract its wCode.
  if (props.selectedCategory) {
    if (props.selectedCategory.categories) {
      const mappedCats = []
      props.selectedCategory.categories.forEach((c) => {
        const cId = typeof c === 'string' ? c : c.id || c._id
        if (cId) {
          const found = categories.value.find((cat) => cat._id === cId || cat.id === cId)
          if (found) mappedCats.push(found.wCode)
        } else if (c.wCode) {
          mappedCats.push(c.wCode)
        }
      })
      formData.value.categories = mappedCats
    }

    if (props.selectedCategory.subCategories) {
      const mappedSubs = []
      props.selectedCategory.subCategories.forEach((s) => {
        const sId = typeof s === 'string' ? s : s.id || s._id
        if (sId) {
          // Flatten all subcategories to search
          for (const cat of categories.value) {
            if (cat.subCategories) {
              const foundSub = cat.subCategories.find((sub) => sub._id === sId || sub.id === sId)
              if (foundSub) {
                mappedSubs.push(foundSub.wCode)
                break
              }
            }
          }
        } else if (s.wCode) {
          mappedSubs.push(s.wCode)
        }
      })
      formData.value.subCategories = mappedSubs
    }
  }
})

const subCategories = computed(() => {
  if (!formData.value.categories.length) {
    return []
  } else {
    const selectedCategories = categories.value.filter((e) => formData.value.categories.includes(e.wCode))
    const allSubCategories = selectedCategories.flatMap((category) =>
      (category.subCategories || []).map((sub) => ({
        ...sub,
        text: getLocalizedValue(sub.name),
        value: sub.wCode,
        code: sub.wCode,
      })),
    )
    return allSubCategories
  }
})
const subCategoryStore = useSubCategoriesStore()
const allergenOptions = subCategoryStore.allergenOptions.map((e) => {
  return { text: e.text, id: e.id }
})

const titleName = computed(() => {
  if (props.selectedCategory && !props.selectedCategory._id) {
    return 'Duplicate'
  } else if (props.selectedCategory && props.selectedCategory._id) {
    return 'Update'
  } else {
    return 'Add'
  }
})

const submit = () => {
  if (validate()) {
    const data: any = formData.value
    // data.code = formData.value.code.toString()
    const cate = JSON.parse(JSON.stringify(categories.value))
    const subCate = JSON.parse(JSON.stringify(subCategories.value))
    data.categories = formData.value.categories
      .map((e) => {
        {
          return { id: cate.find((cat) => cat.wCode === e) ? cate.find((cat) => cat.wCode === e)._id : '' }
        }
      })
      .filter((a) => a.id)
    data.subCategories = formData.value.subCategories
      .map((e) => {
        {
          return {
            id: subCate.find((subCat) => subCat.wCode === e) ? subCate.find((subCat) => subCat.wCode === e)._id : '',
          }
        }
      })
      .filter((a) => a.id)
    data.outletId = servicesStore.selectedRest
    delete data.createdAt
    delete data.updatedAt
    delete data.__v
    if (!data.assetId) {
      delete data.assetId
    }
    // The banner picture goes out only for an item that has or had one, so
    // saving any other item sends exactly what it always did.
    if (!data.bannerImageUrl && !props.selectedCategory?.bannerImageUrl) {
      delete data.bannerImageUrl
    }

    // Build articlesOptionsGroup from the selected option group IDs, preserving
    // any inner articlesOptions that were already attached to an existing group.
    data.articlesOptionsGroup = (formData.value.articlesOptionsGroupIds || []).map((id, idx) => {
      const prev = existingOptionGroups.value[id]
      return {
        id,
        sortOrder: idx,
        ...(prev?.articlesOptions ? { articlesOptions: prev.articlesOptions } : {}),
      }
    })
    delete data.articlesOptionsGroupIds
    const url: any = import.meta.env.VITE_API_BASE_URL
    if (formData.value._id) {
      // if (data.code === props.selectedCategory.code) {
      //   delete data.code
      // }
      axios
        .patch(`${url}/menuItems/${formData.value._id}`, data)
        .then((response) => {
          init({ message: "You've successfully updated", color: 'success' })
          emits('cancel')
        })
        .catch((err) => {
          init({ message: err.response.data.error, color: 'danger' })
        })
    } else {
      axios
        .post(`${url}/menuItems`, data)
        .then((response) => {
          init({ message: "You've successfully created", color: 'success' })
          emits('cancel')
        })
        .catch((err) => {
          init({ message: err.response.data.error, color: 'danger' })
          emits('cancel')
        })
    }
  }
}

const deleteAsset = () => {
  const url: any = import.meta.env.VITE_API_BASE_URL
  axios
    .delete(`${url}/assets/${formData.value.assetId}`)
    .then(() => {
      formData.value.imageUrl = ''
      formData.value.assetId = ''
      init({ message: 'Asset deleted successfully', color: 'success' })
    })
    .catch((err) => {
      init({ message: err.response.data.error, color: 'danger' })
    })
}
</script>

<style lang="scss">
.va-modal__inner {
  min-width: 326px;
}
.schedule {
  font-size: 9px;
  line-height: 14px;
  letter-spacing: 0.4px;
  min-height: 14px;
  font-family: var(--va-font-family);
  color: var(--va-primary);
  font-weight: 700;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
