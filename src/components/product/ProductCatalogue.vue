<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ProductList from './ProductList.vue'
import { Button } from '../ui/button'
import { NativeSelect } from '../ui/input'
import { Empty, EmptyTitle } from '../ui/feedback'
import { t } from '../../services/i18n'
import StoreIcon from '../icons/StoreIcon.vue'
import {
  catalogQueryFromState,
  catalogStateFromQuery,
  filterCatalog,
  productPriceRange,
} from '../../utils/catalogue'
import { formatPrice } from '../../utils/pricing'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'

const props = defineProps({
  products: { type: Array, required: true },
  categories: { type: Array, default: () => [] },
  promotions: Boolean,
  title: { type: String, default: '' },
})
const route = useRoute()
const router = useRouter()
const defaultSort = computed(() => (props.promotions ? 'new-arrival' : 'best-seller'))
const priceLimit = computed(() =>
  Math.max(
    1,
    ...props.products.map((product) => {
      const price = productPriceRange(product).max
      return Number.isFinite(price) ? Math.ceil(price * 100) : 0
    }),
  ),
)
const state = computed(() =>
  catalogStateFromQuery(route.query, {
    defaultSort: defaultSort.value,
    priceLimit: priceLimit.value,
  }),
)
const updateState = (patch) =>
  router.replace({
    path: route.path,
    query: catalogQueryFromState(
      { ...state.value, ...patch },
      { base: route.query, defaultSort: defaultSort.value, priceLimit: priceLimit.value },
    ),
  })
const query = computed({
  get: () => state.value.q,
  set: (value) => updateState({ q: value, page: 1 }),
})
const selectedCategory = computed(() => state.value.category)
const sort = computed({
  get: () => state.value.sort,
  set: (value) => updateState({ sort: value, page: 1 }),
})
const priceRange = computed({
  get: () => state.value.priceRange,
  set: (value) => updateState({ priceRange: value, page: 1 }),
})
const inStock = computed({
  get: () => state.value.inStock,
  set: (value) => updateState({ inStock: value, page: 1 }),
})
const onSale = computed({
  get: () => state.value.onSale,
  set: (value) => updateState({ onSale: value, page: 1 }),
})
const filtersOpen = ref(false)
const layout = computed({
  get: () => state.value.layout,
  set: (value) => updateState({ layout: value }),
})
const pageSize = 10
const visibleCount = ref(pageSize)
const loadMoreSentinel = ref(null)
let loadMoreObserver
const sortOptions = computed(() => [
  { value: 'best-seller', label: t('products.bestSeller') },
  { value: 'new-arrival', label: t('products.newArrival') },
  { value: 'price-asc', label: t('store.priceLow') },
  { value: 'price-desc', label: t('store.priceHigh') },
  { value: 'name-asc', label: t('products.nameAsc') },
  { value: 'name-desc', label: t('products.nameDesc') },
])
const filtered = computed(() =>
  filterCatalog(props.products, {
    category: selectedCategory.value,
    query: query.value,
    min: priceRange.value[0] / 100,
    max: priceRange.value[1] === priceLimit.value ? '' : priceRange.value[1] / 100,
    inStock: inStock.value,
    onSale: onSale.value,
    sort: sort.value,
  }),
)
const visible = computed(() => filtered.value.slice(0, visibleCount.value))
const hasMore = computed(() => visibleCount.value < filtered.value.length)
const loadMore = () => {
  if (!hasMore.value) return
  visibleCount.value = Math.min(filtered.value.length, visibleCount.value + pageSize)
}
const observeLoadMore = () => {
  loadMoreObserver?.disconnect()
  if (typeof IntersectionObserver === 'undefined' || !loadMoreSentinel.value || !hasMore.value)
    return
  loadMoreObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMore()
    },
    { rootMargin: '250px 0px' },
  )
  loadMoreObserver.observe(loadMoreSentinel.value)
}
watch(
  [selectedCategory, query, sort, priceRange, inStock, onSale, () => props.products.length],
  () => {
    visibleCount.value = pageSize
  },
)
watch([loadMoreSentinel, hasMore], () => {
  void nextTick(observeLoadMore)
})
const categoryTo = (id) => ({
  path: route.path,
  query: catalogQueryFromState(
    { ...state.value, category: id == null ? null : Number(id), page: 1 },
    { base: route.query, defaultSort: defaultSort.value, priceLimit: priceLimit.value },
  ),
})
const reset = () => {
  updateState({
    q: '',
    category: null,
    sort: defaultSort.value,
    priceRange: [0, priceLimit.value],
    inStock: false,
    onSale: false,
    layout: 'grid',
    page: 1,
  })
}
const goToPage = (value) => {
  page.value = value
  document.getElementById('catalogue-results')?.scrollIntoView({ block: 'start' })
  document.getElementById('catalogue-results')?.focus({ preventScroll: true })
}

const categoryStripRef = ref(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
const isDraggingStrip = ref(false)
let dragStartX = 0
let dragStartScrollLeft = 0
let didDragStrip = false
let stripResizeObserver

const updateCategoryFade = () => {
  const el = categoryStripRef.value
  if (!el) {
    canScrollLeft.value = false
    canScrollRight.value = false
    return
  }
  canScrollLeft.value = el.scrollLeft > 4
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}

const handleCategoryWheel = (event) => {
  const el = categoryStripRef.value
  if (!el || el.scrollWidth <= el.clientWidth) return
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    event.preventDefault()
    el.scrollLeft += event.deltaY
    updateCategoryFade()
  }
}

const startCategoryDrag = (event) => {
  if (event.pointerType === 'touch' || event.button !== 0) return
  const el = categoryStripRef.value
  if (!el || el.scrollWidth <= el.clientWidth) return
  isDraggingStrip.value = true
  didDragStrip = false
  dragStartX = event.clientX
  dragStartScrollLeft = el.scrollLeft
}

const moveCategoryDrag = (event) => {
  if (!isDraggingStrip.value) return
  const el = categoryStripRef.value
  if (!el) return
  const delta = event.clientX - dragStartX
  if (Math.abs(delta) > 5) didDragStrip = true
  el.scrollLeft = dragStartScrollLeft - delta
  updateCategoryFade()
}

const endCategoryDrag = () => {
  isDraggingStrip.value = false
}

const handleCategoryClickCapture = (event) => {
  if (didDragStrip) {
    event.preventDefault()
    event.stopPropagation()
    didDragStrip = false
  }
}

const categoryFadeStyle = computed(() => {
  if (canScrollLeft.value && canScrollRight.value) {
    const mask = 'linear-gradient(to right, transparent, black 20px, black calc(100% - 24px), transparent)'
    return { maskImage: mask, WebkitMaskImage: mask }
  }
  if (canScrollRight.value) {
    const mask = 'linear-gradient(to right, black calc(100% - 24px), transparent)'
    return { maskImage: mask, WebkitMaskImage: mask }
  }
  if (canScrollLeft.value) {
    const mask = 'linear-gradient(to right, transparent, black 20px, black)'
    return { maskImage: mask, WebkitMaskImage: mask }
  }
  return {}
})

const scrollActiveCategoryIntoView = async () => {
  await nextTick()
  const el = categoryStripRef.value
  if (!el) return
  el.querySelector('[aria-current="page"]')?.scrollIntoView({
    behavior: 'smooth',
    inline: 'center',
    block: 'nearest',
  })
  updateCategoryFade()
}

watch(
  () => props.categories.length,
  async () => {
    await nextTick()
    updateCategoryFade()
  },
)

watch(selectedCategory, () => {
  void scrollActiveCategoryIntoView()
})

onMounted(() => {
  updateCategoryFade()
  observeLoadMore()
  if (typeof ResizeObserver !== 'undefined' && categoryStripRef.value) {
    stripResizeObserver = new ResizeObserver(updateCategoryFade)
    stripResizeObserver.observe(categoryStripRef.value)
  }
  window.addEventListener('pointermove', moveCategoryDrag)
  window.addEventListener('pointerup', endCategoryDrag)
  window.addEventListener('pointercancel', endCategoryDrag)
})

onUnmounted(() => {
  stripResizeObserver?.disconnect()
  loadMoreObserver?.disconnect()
  window.removeEventListener('pointermove', moveCategoryDrag)
  window.removeEventListener('pointerup', endCategoryDrag)
  window.removeEventListener('pointercancel', endCategoryDrag)
})
</script>

<template>
  <h1 v-if="title" class="!mx-auto !mt-0 !mb-4 text-center">{{ title }}</h1>
  <div
    class="mb-4 flex min-w-0 items-center gap-2 rounded-full border border-white/70 bg-white/70 p-1.5 shadow-[0_10px_28px_-8px_rgba(17,17,17,0.16),0_2px_8px_rgba(17,17,17,0.06),inset_0_1px_1.5px_rgba(255,255,255,0.92),inset_0_-1px_1px_rgba(17,17,17,0.05)] backdrop-blur-2xl backdrop-saturate-180"
  >
    <label class="flex min-w-0 flex-1 items-center gap-2 pl-3 pr-1">
      <span class="sr-only">{{ t('products.search') }}</span>
      <StoreIcon name="search" class="size-4 shrink-0 text-muted" />
      <input
        id="product-search"
        v-model="query"
        type="search"
        :placeholder="t('store.searchPlaceholder')"
        class="min-h-9 w-full min-w-0 bg-transparent text-xs text-ink placeholder:text-muted/80 outline-none sm:min-h-10 sm:text-sm"
      />
      <button
        v-if="query.trim()"
        type="button"
        class="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-ink/10 text-ink transition-colors hover:bg-ink/20"
        :aria-label="t('products.clearFilters')"
        @click="query = ''"
      >
        <span aria-hidden="true" class="text-sm leading-none">×</span>
      </button>
    </label>
    <span class="h-6 w-px shrink-0 bg-ink/10" aria-hidden="true" />
    <label
      class="flex shrink-0 items-center text-xs font-medium"
      :aria-label="t('products.sort')"
    >
      <span class="sr-only">{{ t('products.sort') }}</span>
      <NativeSelect
        id="product-sort"
        v-model="sort"
        class="min-h-9 max-w-36 rounded-full border-0 bg-white/80 px-3 text-xs font-semibold text-ink shadow-[0_1px_4px_rgba(17,17,17,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-black/5 sm:min-h-10 sm:max-w-44 sm:px-3.5 sm:text-sm"
      >
        <option v-for="option in sortOptions" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </NativeSelect>
    </label>
  </div>
  <nav
    v-if="categories.length"
    ref="categoryStripRef"
    class="mb-6 flex min-w-0 select-none items-center gap-1.5 overflow-x-auto py-0.5 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    :class="
      canScrollLeft || canScrollRight
        ? isDraggingStrip
          ? 'cursor-grabbing'
          : 'cursor-grab'
        : ''
    "
    :style="categoryFadeStyle"
    :aria-label="t('products.shopByCategory')"
    @scroll.passive="updateCategoryFade"
    @wheel="handleCategoryWheel"
    @pointerdown="startCategoryDrag"
    @click.capture="handleCategoryClickCapture"
  >
    <RouterLink
      :to="categoryTo(null)"
      replace
      draggable="false"
      :aria-current="selectedCategory === null ? 'page' : undefined"
      class="inline-flex min-h-9 shrink-0 items-center justify-center rounded-full px-4 text-xs font-semibold no-underline transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-10 sm:px-5 sm:text-sm"
      :class="
        selectedCategory === null
          ? 'bg-ink text-white shadow-xs'
          : 'bg-accent-soft text-ink hover:bg-line/70'
      "
      >{{ t('products.all') }}</RouterLink
    >
    <RouterLink
      v-for="category in categories"
      :key="category.id"
      :to="categoryTo(category.id)"
      replace
      draggable="false"
      :aria-current="selectedCategory === Number(category.id) ? 'page' : undefined"
      class="inline-flex min-h-9 shrink-0 items-center justify-center rounded-full px-4 text-xs font-semibold whitespace-nowrap no-underline transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-10 sm:px-5 sm:text-sm"
      :class="
        selectedCategory === Number(category.id)
          ? 'bg-ink text-white shadow-xs'
          : 'bg-accent-soft text-ink hover:bg-line/70'
      "
      >{{ category.name }}</RouterLink
    >
  </nav>
  <slot name="after-categories" />
  <div
    class="grid items-start gap-7"
    :class="{ 'lg:grid-cols-[220px_minmax(0,1fr)]': !promotions }"
  >
    <div v-if="!promotions" class="hidden lg:block">
      <aside
        id="catalogue-filters"
        class="rounded-2xl bg-paper p-5"
        :aria-label="t('store.filters')"
      >
        <div class="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
          <h2 class="flex items-center gap-2 text-base font-semibold">
            <StoreIcon name="filters" class="size-4" />{{ t('store.filters') }}
          </h2>
          <button
            class="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-accent-soft hover:text-accent"
            :aria-label="t('products.clearFilters')"
            :title="t('products.clearFilters')"
            @click="reset"
          >
            <StoreIcon name="refresh" class="size-4" />
          </button>
        </div>
        <fieldset>
          <legend class="text-sm font-semibold">{{ t('store.priceRange') }}</legend>
          <SliderRoot
            v-model="priceRange"
            :min="0"
            :max="priceLimit"
            :step="1"
            :min-steps-between-thumbs="0"
            class="relative flex min-h-11 w-full touch-none select-none items-center"
            :aria-label="t('store.priceRange')"
          >
            <SliderTrack class="relative h-1.5 grow rounded-full bg-line"
              ><SliderRange class="absolute h-full rounded-full bg-accent"
            /></SliderTrack>
            <SliderThumb
              v-for="(value, index) in priceRange"
              :key="index"
              :aria-label="t(index === 0 ? 'store.minPrice' : 'store.maxPrice')"
              :aria-valuetext="formatPrice(value / 100)"
              class="relative block size-5 cursor-grab rounded-full border-2 border-white bg-accent shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent after:absolute after:-inset-3 after:content-['']"
            />
          </SliderRoot>
          <div class="mt-2 grid grid-cols-2 gap-3 text-sm tabular-nums">
            <output
              class="rounded-md border border-line px-2 py-2"
              :aria-label="t('store.minPrice')"
              >{{ formatPrice(priceRange[0] / 100) }}</output
            ><output
              class="rounded-md border border-line px-2 py-2 text-right"
              :aria-label="t('store.maxPrice')"
              >{{ formatPrice(priceRange[1] / 100) }}</output
            >
          </div>
        </fieldset>
      </aside>
    </div>
    <section
      id="catalogue-results"
      class="min-w-0 scroll-mt-44 focus-visible:outline-2 focus-visible:outline-accent"
      tabindex="-1"
    >
      <Empty v-if="!visible.length" class="min-h-64 rounded-xl"
        ><span class="store-icon-tile"><StoreIcon name="search" class="size-5" /></span
        ><EmptyTitle>{{
          products.length
            ? t('products.noMatch')
            : t(promotions ? 'promotions.empty' : 'products.empty')
        }}</EmptyTitle
        ><Button variant="outline" class="mt-3 min-h-11" @click="reset">{{
          t('products.clearFilters')
        }}</Button></Empty
      >
      <slot v-else name="results" :products="filtered" :visible="visible">
        <ProductList
          :products="visible"
          :show-description="layout === 'list'"
          :class="{ 'store-product-list': layout === 'list' }"
        />
        <div
          v-if="hasMore"
          ref="loadMoreSentinel"
          class="mt-6 flex justify-center py-2"
          aria-hidden="true"
        >
          <span class="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
        </div>
      </slot>
    </section>
  </div>
</template>
