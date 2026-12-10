<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import BannerCarousel from '../components/home/BannerCarousel.vue'
import StoreIcon from '../components/icons/StoreIcon.vue'
import ProductGridSkeleton from '../components/product/ProductGridSkeleton.vue'
import ProductList from '../components/product/ProductList.vue'
import { Button } from '../components/ui/button.js'
import { Alert, AlertDescription, AlertTitle, Skeleton } from '../components/ui/feedback.js'
import { getBanners } from '../services/bannerService'
import { t } from '../services/i18n'
import { getProductReviews, getProducts } from '../services/productService'
import { getSettings } from '../services/settingsService'
import {
  maskReviewerName,
  selectHomepageReviews,
  selectHomepageShowcase,
} from '../utils/homepage'
import { productSlug } from '../utils/slug'

const brandPillars = [
  { icon: 'leaf', title: 'home.pillars.pureTitle', body: 'home.pillars.pureBody' },
  { icon: 'gift', title: 'home.pillars.giftTitle', body: 'home.pillars.giftBody' },
  { icon: 'qr', title: 'home.pillars.paymentTitle', body: 'home.pillars.paymentBody' },
]

const marqueeHighlights = [
  { icon: 'truck', key: 'home.marquee.freeDelivery' },
  { icon: 'spark', key: 'home.marquee.pureNatural' },
  { icon: 'clock', key: 'home.marquee.freshDaily' },
  { icon: 'check', key: 'home.marquee.noPreservatives' },
  { icon: 'package', key: 'home.marquee.giftReady' },
  { icon: 'card', key: 'home.marquee.instantPayment' },
]

const banners = ref([])
const bannersLoading = ref(true)

const products = ref([])
const productsLoading = ref(true)
const productsFailed = ref(false)

const reviews = ref([])
const siteSettings = ref({})

const showcase = computed(() => selectHomepageShowcase(products.value))
const brandName = computed(() => siteSettings.value.site_name || 'MongKol')
const brandDescription = computed(
  () => siteSettings.value.site_description?.trim() || t('home.aboutDescription'),
)
const heroFallbackDescription = computed(
  () => siteSettings.value.site_description?.trim() || t('store.heroDescription'),
)

const loadList = async (fetcher, target, loading) => {
  try {
    target.value = await fetcher()
  } catch {
    target.value = []
  } finally {
    loading.value = false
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
  reviews.value = selectHomepageReviews(batches)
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
  void loadList(getBanners, banners, bannersLoading)
  void loadProducts()
  void loadSettings()
})
</script>

<template>
  <main id="main-content" tabindex="-1" class="pb-14 md:pb-20">
    <!-- 1. Hero -->
    <section class="w-full" :aria-label="t('home.heroBanners')">
      <template v-if="bannersLoading">
        <h1 class="sr-only">{{ brandName }}</h1>
        <Skeleton class="aspect-[16/7] w-full rounded-none" />
      </template>

      <template v-else-if="banners.length">
        <h1 class="sr-only">{{ brandName }}</h1>
        <BannerCarousel :banners="banners" full-width @empty="banners = []" />
      </template>

      <div v-else class="store-container mt-4 md:mt-6">
        <div
          class="rounded-2xl border border-line bg-accent-soft px-6 py-10 sm:px-10 sm:py-14 md:py-16"
        >
          <h1 class="home-heading-xl max-w-[20ch] text-ink">
            {{ t('store.heroTitle') }}
          </h1>
          <p class="mt-4 max-w-[54ch] text-sm leading-relaxed text-muted sm:text-base">
            {{ heroFallbackDescription }}
          </p>
          <div class="mt-7">
            <Button :as="RouterLink" to="/products" size="lg">
              {{ t('store.shopNow') }}
              <StoreIcon name="arrow" class="size-4 shrink-0" />
            </Button>
          </div>
        </div>
      </div>
    </section>

    <!-- Moving Highlights Strip -->
    <div
      class="home-marquee mt-4 w-full overflow-hidden border-y border-ink bg-paper py-3 text-ink md:mt-6"
      role="region"
      aria-label="Store highlights"
    >
      <div class="home-marquee-track flex w-max items-center">
        <div
          v-for="copy in 2"
          :key="copy"
          class="flex shrink-0 items-center"
          :aria-hidden="copy === 2 ? 'true' : undefined"
        >
          <span
            v-for="item in marqueeHighlights"
            :key="`${copy}-${item.key}`"
            class="inline-flex items-center gap-2 px-7 text-xs font-semibold tracking-wide whitespace-nowrap sm:px-10 sm:text-sm"
          >
            <StoreIcon :name="item.icon" class="size-4 shrink-0 text-ink" />
            <span>{{ t(item.key) }}</span>
          </span>
        </div>
      </div>
    </div>

    <div class="store-container">
      <!-- 2. Best Sellers (with Featured fallback & catalog error retry) -->
    <section
      v-if="productsLoading || productsFailed || showcase.bestSellers.length"
      class="home-section"
      aria-labelledby="home-bestsellers-title"
    >
      <div class="home-section-heading">
        <hr class="m-0 flex-1 border-0 border-t border-line" aria-hidden="true" />
        <h2 id="home-bestsellers-title" class="home-heading shrink-0">
          {{
            showcase.isBestSellerFallback && !productsLoading
              ? t('home.featuredProducts')
              : t('home.bestSellers')
          }}
        </h2>
        <hr class="m-0 flex-1 border-0 border-t border-line" aria-hidden="true" />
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

      <div v-if="!productsFailed" class="mt-6 flex justify-center">
        <RouterLink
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
    </section>

    <!-- 5. Promotions (auto-hidden when empty or failed) -->
    <section
      v-if="!productsLoading && !productsFailed && showcase.promotions.length"
      class="home-section"
      aria-labelledby="home-promotions-title"
    >
      <div class="home-section-heading">
        <hr class="m-0 flex-1 border-0 border-t border-line" aria-hidden="true" />
        <h2 id="home-promotions-title" class="home-heading shrink-0">
          {{ t('home.promotions') }}
        </h2>
        <hr class="m-0 flex-1 border-0 border-t border-line" aria-hidden="true" />
      </div>
      <ProductList :products="showcase.promotions" />
      <div class="mt-6 flex justify-center">
        <RouterLink to="/promotion" class="home-text-link">
          {{ t('home.viewAll') }}
          <StoreIcon name="arrow" class="size-4 shrink-0" />
        </RouterLink>
      </div>
    </section>

    <!-- 5. Brand & Gifting Editorial Band -->
    <section
      class="home-section border-t border-line pt-10 md:pt-14"
      aria-labelledby="home-brand-title"
    >
      <div class="grid gap-8 md:grid-cols-12 md:items-start md:gap-12">
        <div class="md:col-span-6">
          <h2 id="home-brand-title" class="home-heading">
            {{ t('home.aboutTitle') }}
          </h2>
          <p class="mt-4 max-w-[48ch] text-sm leading-relaxed text-muted sm:text-base">
            {{ brandDescription }}
          </p>
          <RouterLink to="/about" class="home-text-link mt-5">
            {{ t('home.ourStory') }}
            <StoreIcon name="arrow" class="size-4 shrink-0" />
          </RouterLink>
        </div>

        <ul role="list" class="divide-y divide-line md:col-span-6">
          <li
            v-for="pillar in brandPillars"
            :key="pillar.icon"
            class="flex items-start gap-3.5 py-4 first:pt-0 last:pb-0"
          >
            <StoreIcon :name="pillar.icon" class="mt-0.5 size-5 shrink-0 text-ink" />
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

    <!-- 6. Customer Reviews (auto-hidden when none qualify) -->
    <section v-if="reviews.length" class="home-section" aria-labelledby="home-reviews-title">
      <div class="home-section-heading">
        <hr class="m-0 flex-1 border-0 border-t border-line" aria-hidden="true" />
        <h2 id="home-reviews-title" class="home-heading shrink-0">
          {{ t('reviews.title') }}
        </h2>
        <hr class="m-0 flex-1 border-0 border-t border-line" aria-hidden="true" />
      </div>
      <div class="grid gap-5 md:grid-cols-3">
        <article
          v-for="review in reviews"
          :key="`${review.product.id}-${review.id}`"
          class="flex flex-col rounded-2xl border border-line bg-paper p-5 shadow-xs transition-colors hover:border-accent/40"
        >
          <div class="flex gap-1">
            <StoreIcon
              v-for="star in 5"
              :key="star"
              name="star"
              :class="star <= review.rating ? 'fill-current text-amber-500' : 'fill-current text-line'"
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
            {{ maskReviewerName(review.customer_name) || t('reviews.buyer') }}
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
    </div>
  </main>
</template>

<style scoped>
.home-section {
  margin-top: clamp(2.5rem, 5.5vw, 4.5rem);
}

.home-section-heading {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.5rem;
  text-align: center;
}

@media (min-width: 640px) {
  .home-section-heading {
    gap: 1.5rem;
  }
}

.home-heading-xl {
  font-size: clamp(1.9rem, 3.6vw, 2.75rem);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.home-heading {
  color: var(--color-ink);
  font-size: clamp(1.25rem, 2.4vw, 1.875rem);
  font-weight: 700;
  line-height: 1.22;
  letter-spacing: -0.025em;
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

@keyframes home-marquee-scroll {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

.home-marquee-track {
  animation: home-marquee-scroll 28s linear infinite;
  will-change: transform;
}

.home-marquee:hover .home-marquee-track {
  animation-play-state: paused;
}

@media (prefers-reduced-motion: reduce) {
  .home-marquee-track {
    animation: none;
  }
}
</style>
