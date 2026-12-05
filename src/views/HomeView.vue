<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import BannerCarousel from '../components/home/BannerCarousel.vue'
import StoreIcon from '../components/icons/StoreIcon.vue'
import CategoryCard from '../components/product/CategoryCard.vue'
import ProductGridSkeleton from '../components/product/ProductGridSkeleton.vue'
import ProductList from '../components/product/ProductList.vue'
import { Button } from '../components/ui/button.js'
import { Alert, AlertDescription, AlertTitle, Skeleton } from '../components/ui/feedback.js'
import { getBanners } from '../services/bannerService'
import { getCategories } from '../services/categoryService'
import { t } from '../services/i18n'
import { getProductReviews, getProducts } from '../services/productService'
import { getSettings } from '../services/settingsService'
import { selectHomepageReviews, selectHomepageShowcase } from '../utils/homepage'
import { productSlug } from '../utils/slug'

const trustItems = [
  { icon: 'leaf', label: 'home.naturalAndPure' },
  { icon: 'shieldCheck', label: 'home.noPreservatives' },
  { icon: 'gift', label: 'home.luxuryGiftReady' },
  { icon: 'qr', label: 'home.khqrPayment' },
]

const brandPillars = [
  { icon: 'leaf', title: 'home.pillars.pureTitle', body: 'home.pillars.pureBody' },
  { icon: 'gift', title: 'home.pillars.giftTitle', body: 'home.pillars.giftBody' },
  { icon: 'qr', title: 'home.pillars.paymentTitle', body: 'home.pillars.paymentBody' },
]

const banners = ref([])
const bannersLoading = ref(true)

const categories = ref([])
const categoriesLoading = ref(true)

const products = ref([])
const productsLoading = ref(true)
const productsFailed = ref(false)

const reviews = ref([])
const siteSettings = ref({})

const showcase = computed(() => selectHomepageShowcase(products.value, categories.value))
const brandName = computed(() => siteSettings.value.site_name || 'MongKol')
const brandDescription = computed(
  () => siteSettings.value.site_description?.trim() || t('home.aboutDescription'),
)
const heroFallbackDescription = computed(
  () => siteSettings.value.site_description?.trim() || t('store.heroDescription'),
)

const loadBanners = async () => {
  try {
    banners.value = await getBanners()
  } catch {
    banners.value = []
  } finally {
    bannersLoading.value = false
  }
}

const loadCategories = async () => {
  try {
    categories.value = await getCategories()
  } catch {
    categories.value = []
  } finally {
    categoriesLoading.value = false
  }
}

const loadSettings = async () => {
  try {
    siteSettings.value = (await getSettings()) || {}
  } catch {
    siteSettings.value = {}
  }
}

const loadReviews = async (candidates) => {
  if (!candidates.length) {
    reviews.value = []
    return
  }
  const settled = await Promise.allSettled(
    candidates.map(async (product) => {
      const { data } = await getProductReviews(product.id)
      return { product, reviews: data || [] }
    }),
  )
  const batches = settled
    .filter((result) => result.status === 'fulfilled')
    .map((result) => result.value)
  reviews.value = selectHomepageReviews(batches, { limit: 3 })
}

const loadProducts = async () => {
  productsLoading.value = true
  productsFailed.value = false
  try {
    products.value = await getProducts()
    void loadReviews(showcase.value.reviewCandidates)
  } catch {
    productsFailed.value = true
    reviews.value = []
  } finally {
    productsLoading.value = false
  }
}

onMounted(() => {
  void loadBanners()
  void loadCategories()
  void loadProducts()
  void loadSettings()
})
</script>

<template>
  <main id="main-content" tabindex="-1" class="store-container pb-14 md:pb-20">
    <!-- 1. Hero -->
    <section class="mt-4 md:mt-6" :aria-label="t('home.featuredPromotions')">
      <template v-if="bannersLoading">
        <h1 class="sr-only">{{ brandName }}</h1>
        <Skeleton class="aspect-[16/9] w-full rounded-2xl" />
      </template>

      <template v-else-if="banners.length">
        <h1 class="sr-only">{{ brandName }}</h1>
        <BannerCarousel :banners="banners" @empty="banners = []" />
        <div
          class="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5"
        >
          <p class="text-sm font-medium text-muted">
            {{ t('store.heroTitle') }}
          </p>
          <div class="flex flex-wrap items-center gap-2.5">
            <Button :as="RouterLink" to="/products">
              {{ t('store.shopNow') }}
              <StoreIcon name="arrow" class="size-4 shrink-0" />
            </Button>
            <Button :as="RouterLink" to="/categories" variant="outline">
              {{ t('home.browseCategories') }}
            </Button>
          </div>
        </div>
      </template>

      <div
        v-else
        class="rounded-2xl border border-line bg-accent-soft px-6 py-10 sm:px-10 sm:py-14 md:py-16"
      >
        <p class="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
          {{ t('store.heroEyebrow') }}
        </p>
        <h1 class="home-heading-xl mt-3 max-w-[20ch] text-ink">
          {{ t('store.heroTitle') }}
        </h1>
        <p class="mt-4 max-w-[54ch] text-sm leading-relaxed text-muted sm:text-base">
          {{ heroFallbackDescription }}
        </p>
        <div class="mt-7 flex flex-wrap items-center gap-3">
          <Button :as="RouterLink" to="/products" size="lg">
            {{ t('store.shopNow') }}
            <StoreIcon name="arrow" class="size-4 shrink-0" />
          </Button>
          <Button :as="RouterLink" to="/categories" variant="outline" size="lg">
            {{ t('home.browseCategories') }}
          </Button>
        </div>
      </div>
    </section>

    <!-- 2. Static Trust Strip -->
    <section class="mt-6 border-y border-line py-4" :aria-label="t('home.aboutTitle')">
      <ul role="list" class="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
        <li
          v-for="item in trustItems"
          :key="item.icon"
          class="flex items-center gap-2.5 text-xs font-semibold text-ink sm:text-sm md:justify-center"
        >
          <StoreIcon :name="item.icon" class="size-5 shrink-0 text-ink" />
          <span>{{ t(item.label) }}</span>
        </li>
      </ul>
    </section>

    <!-- 3. Shop by Category -->
    <section
      v-if="categoriesLoading || showcase.categories.length"
      class="home-section"
      aria-labelledby="home-categories-title"
    >
      <div class="home-section-heading">
        <h2 id="home-categories-title" class="home-heading">
          {{ t('products.shopByCategory') }}
        </h2>
        <RouterLink to="/categories" class="home-text-link">
          {{ t('home.viewAll') }}
          <StoreIcon name="arrow" class="size-4 shrink-0" />
        </RouterLink>
      </div>

      <div
        v-if="categoriesLoading"
        class="grid grid-cols-2 gap-4 lg:grid-cols-4"
        aria-busy="true"
        role="status"
        :aria-label="t('productDetail.loading')"
      >
        <div v-for="placeholder in 4" :key="placeholder" class="space-y-3">
          <Skeleton class="aspect-square w-full rounded-2xl" />
          <Skeleton class="h-5 w-2/3" />
        </div>
      </div>

      <div v-else class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <CategoryCard
          v-for="category in showcase.categories"
          :key="category.id"
          :category="category"
          :products="products"
          photo-tile
        />
      </div>
    </section>

    <!-- 4. Best Sellers (with Featured fallback & catalog error retry) -->
    <section
      v-if="productsLoading || productsFailed || showcase.bestSellers.length"
      class="home-section"
      aria-labelledby="home-bestsellers-title"
    >
      <div class="home-section-heading">
        <h2 id="home-bestsellers-title" class="home-heading">
          {{
            showcase.isBestSellerFallback && !productsLoading
              ? t('home.featuredProducts')
              : t('home.bestSellers')
          }}
        </h2>
        <RouterLink
          v-if="!productsFailed"
          :to="{
            path: '/products',
            query: showcase.isBestSellerFallback ? {} : { sort: 'best-seller' },
          }"
          class="home-text-link"
        >
          {{ t('home.viewAll') }}
          <StoreIcon name="arrow" class="size-4 shrink-0" />
        </RouterLink>
      </div>

      <ProductGridSkeleton v-if="productsLoading" :count="4" />

      <Alert v-else-if="productsFailed" class="border-line bg-accent-soft">
        <AlertTitle>{{ t('home.loadError') }}</AlertTitle>
        <AlertDescription class="mt-3">
          <Button variant="outline" size="sm" @click="loadProducts">
            {{ t('productDetail.retry') }}
          </Button>
        </AlertDescription>
      </Alert>

      <ProductList v-else :products="showcase.bestSellers" />
    </section>

    <!-- 5. Promotions (auto-hidden when empty or failed) -->
    <section
      v-if="!productsLoading && !productsFailed && showcase.promotions.length"
      class="home-section"
      aria-labelledby="home-promotions-title"
    >
      <div class="home-section-heading">
        <h2 id="home-promotions-title" class="home-heading">
          {{ t('home.promotions') }}
        </h2>
        <RouterLink to="/promotion" class="home-text-link">
          {{ t('home.viewAll') }}
          <StoreIcon name="arrow" class="size-4 shrink-0" />
        </RouterLink>
      </div>
      <ProductList :products="showcase.promotions" />
    </section>

    <!-- 6. Brand & Gifting Editorial Band -->
    <section class="home-section" aria-labelledby="home-brand-title">
      <div
        class="grid gap-8 rounded-2xl border border-line bg-accent-soft p-6 sm:p-8 md:grid-cols-12 md:items-center md:gap-10 md:p-12"
      >
        <div class="md:col-span-6">
          <p class="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            {{ t('home.brandEyebrow') }}
          </p>
          <h2 id="home-brand-title" class="home-heading mt-2">
            {{ t('home.aboutTitle') }}
          </h2>
          <p class="mt-4 max-w-[48ch] text-sm leading-relaxed text-muted sm:text-base">
            {{ brandDescription }}
          </p>
          <div class="mt-6 flex flex-wrap items-center gap-3">
            <Button :as="RouterLink" to="/about">
              {{ t('home.aboutLink') }}
              <StoreIcon name="arrow" class="size-4 shrink-0" />
            </Button>
            <Button :as="RouterLink" to="/products" variant="outline">
              {{ t('home.browseAll') }}
            </Button>
          </div>
        </div>

        <ul role="list" class="grid gap-3 md:col-span-6">
          <li
            v-for="pillar in brandPillars"
            :key="pillar.icon"
            class="flex items-start gap-3.5 rounded-xl border border-line bg-paper p-4 sm:p-5"
          >
            <span
              class="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-ink"
              aria-hidden="true"
            >
              <StoreIcon :name="pillar.icon" class="size-5" />
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-bold text-ink sm:text-base">
                {{ t(pillar.title) }}
              </h3>
              <p class="mt-1 text-sm leading-relaxed text-muted">
                {{ t(pillar.body) }}
              </p>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <!-- 7. Customer Reviews (auto-hidden when none qualify) -->
    <section v-if="reviews.length" class="home-section" aria-labelledby="home-reviews-title">
      <div class="home-section-heading">
        <h2 id="home-reviews-title" class="home-heading">
          {{ t('reviews.title') }}
        </h2>
      </div>
      <div class="grid gap-4 md:grid-cols-3">
        <article
          v-for="review in reviews"
          :key="`${review.product.id}-${review.id}`"
          class="flex flex-col rounded-2xl border border-line bg-paper p-5 sm:p-6"
        >
          <div class="flex gap-1 text-ink">
            <StoreIcon
              v-for="star in 5"
              :key="star"
              name="star"
              :class="{ 'fill-current': star <= review.rating }"
              class="size-4"
            />
            <span class="sr-only">{{ review.rating }} / 5</span>
          </div>
          <blockquote
            class="mt-3 mb-4 line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-ink [overflow-wrap:anywhere]"
          >
            {{ review.description }}
          </blockquote>
          <p class="mt-auto text-sm font-bold text-ink">
            {{ review.customer_name || t('reviews.buyer') }}
          </p>
          <RouterLink
            :to="`/products/${productSlug(review.product)}#reviews-title`"
            class="home-text-link mt-1"
          >
            {{ review.product.name }}
            <StoreIcon name="arrow" class="size-4 shrink-0" />
          </RouterLink>
        </article>
      </div>
    </section>
  </main>
</template>

<style scoped>
.home-section {
  margin-top: clamp(2.5rem, 5.5vw, 4.5rem);
}

.home-section-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  column-gap: 1rem;
  row-gap: 0.5rem;
  margin-bottom: 1.25rem;
}

.home-heading-xl {
  font-size: clamp(1.85rem, 4.2vw, 3.1rem);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -0.04em;
}

.home-heading {
  color: var(--color-ink);
  font-size: clamp(1.45rem, 3vw, 2.2rem);
  font-weight: 750;
  line-height: 1.22;
  letter-spacing: -0.035em;
}

.home-heading-xl:lang(km),
.home-heading:lang(km) {
  letter-spacing: normal;
  line-height: 1.35;
}

.home-text-link {
  display: inline-flex;
  min-height: 2.75rem;
  width: fit-content;
  align-items: center;
  gap: 0.5rem;
  color: var(--color-ink);
  font-size: 0.875rem;
  font-weight: 700;
  text-decoration: none;
}

.home-text-link:hover {
  text-decoration: underline;
  text-underline-offset: 0.3em;
}

.home-text-link:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
  border-radius: 0.375rem;
}
</style>
