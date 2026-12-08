<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ProductCatalogue from '../components/product/ProductCatalogue.vue'
import ProductList from '../components/product/ProductList.vue'
import ProductGridSkeleton from '../components/product/ProductGridSkeleton.vue'
import { Button } from '../components/ui/button'
import { Alert, AlertTitle, Empty, EmptyTitle } from '../components/ui/feedback'
import { formatExpiry, formatPrice, groupPromotions, isOnPromotion } from '../utils/pricing'
import { getProducts } from '../services/productService'
import { t } from '../services/i18n'
import StoreIcon from '../components/icons/StoreIcon.vue'

const products = ref([])
const loading = ref(true)
const error = ref('')
const route = useRoute()
const router = useRouter()
const promotions = computed(() => products.value.filter(isOnPromotion))
const groupedOffers = (list) => groupPromotions(list).filter((group) => group.discount)
const categories = computed(() => [
  ...new Map(
    promotions.value
      .filter((product) => product.category)
      .map((product) => [product.category.id, product.category]),
  ).values(),
])
const offerAmount = (discount) =>
  discount.type === 'percentage' ? `${Number(discount.value)}%` : formatPrice(discount.value)
const loadPromotions = async () => {
  loading.value = true
  error.value = ''
  try {
    products.value = await getProducts()
  } catch {
    error.value = t('promotions.loadError')
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  window.scrollTo(0, 0)
  // Previously shared offer links now open the complete promotion collection.
  if (route.query.offer != null) {
    const query = { ...route.query }
    delete query.offer
    router.replace({ path: route.path, query })
  }
  loadPromotions()
})
</script>

<template>
  <main id="main-content" tabindex="-1" class="store-container pb-16 pt-6" :aria-busy="loading">
    <h1 class="!mx-auto !mt-0 !mb-4 text-center">{{ t('promotions.title') }}</h1>
    <ProductGridSkeleton v-if="loading" class="mt-6" />
    <Alert v-else-if="error" class="mt-6 border-danger-line bg-danger-soft"
      ><AlertTitle>{{ error }}</AlertTitle
      ><Button variant="outline" class="mt-4" @click="loadPromotions">{{
        t('productDetail.retry')
      }}</Button></Alert
    >
    <Empty v-else-if="!promotions.length" class="mt-6 min-h-64 rounded-xl">
      <span class="store-icon-tile"><StoreIcon name="tag" class="size-5" /></span>
      <EmptyTitle>{{ t('promotions.empty') }}</EmptyTitle>
      <Button as-child class="mt-3">
        <RouterLink to="/products"
          ><StoreIcon name="grid" />{{ t('orders.shopProducts') }}</RouterLink
        >
      </Button>
    </Empty>
    <ProductCatalogue v-else :products="promotions" :categories="categories" promotions>
      <template #results="{ products: filteredPromotions }">
        <div class="grid gap-10">
          <section
            v-for="(group, index) in groupedOffers(filteredPromotions)"
            :key="group.key"
            :class="{ 'pt-2': index > 0 }"
            :aria-label="group.discount.name"
          >
            <header class="mb-6 flex flex-col items-center text-center">
              <div class="flex w-full items-center gap-4 sm:gap-6">
                <hr class="m-0 flex-1 border-0 border-t border-line" aria-hidden="true" />
                <h2
                  class="m-0 shrink-0 text-xl font-bold leading-tight tracking-tight text-ink sm:text-2xl"
                >
                  {{ group.discount.name }}
                </h2>
                <hr class="m-0 flex-1 border-0 border-t border-line" aria-hidden="true" />
              </div>
              <p
                v-if="group.discount.description"
                class="m-0 mt-1.5 max-w-xl text-sm leading-relaxed text-muted sm:text-base"
              >
                {{ group.discount.description }}
              </p>
              <div
                class="mt-3 inline-flex max-w-full flex-wrap items-center justify-center gap-2.5 rounded-full border border-white/75 bg-white/75 py-1.5 pl-1.5 pr-4 shadow-[0_10px_28px_-8px_rgba(17,17,17,0.14),0_2px_8px_rgba(17,17,17,0.06),inset_0_1px_1.5px_rgba(255,255,255,0.92),inset_0_-1px_1px_rgba(17,17,17,0.04)] backdrop-blur-2xl backdrop-saturate-180"
              >
                <span
                  class="inline-flex shrink-0 items-center justify-center rounded-full bg-sale px-3.5 py-1.5 text-xs font-bold tracking-wide text-white tabular-nums shadow-xs sm:text-sm"
                >
                  {{ offerAmount(group.discount) }} {{ t('promotions.off') }}
                </span>
                <p
                  v-if="group.discount.end_date"
                  class="m-0 flex items-center gap-1.5 text-xs font-medium text-muted sm:text-sm"
                >
                  <StoreIcon name="clock" class="size-3.5 shrink-0" />
                  <span>{{ t('promotions.expireOn') }}</span>
                  <time :datetime="group.discount.end_date" class="font-semibold text-ink">{{
                    formatExpiry(group.discount.end_date)
                  }}</time>
                </p>
              </div>
            </header>
            <ProductList :products="group.products" />
          </section>
        </div>
      </template>
    </ProductCatalogue>
  </main>
</template>
