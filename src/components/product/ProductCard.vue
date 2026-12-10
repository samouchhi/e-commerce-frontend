<script>
import { ref as vueRef } from 'vue'
import { getCart as readSharedCart } from '../../services/cartService'

// Share a single cart ref + window listener across all mounted ProductCard instances.
const sharedCart = vueRef([])
let cartSubscriberCount = 0
const syncSharedCart = () => {
  sharedCart.value = readSharedCart()
}
const subscribeCart = () => {
  if (cartSubscriberCount === 0) {
    syncSharedCart()
    window.addEventListener('cart-updated', syncSharedCart)
  }
  cartSubscriberCount += 1
}
const unsubscribeCart = () => {
  cartSubscriberCount = Math.max(0, cartSubscriberCount - 1)
  if (cartSubscriberCount === 0) {
    window.removeEventListener('cart-updated', syncSharedCart)
  }
}

// Share a single IntersectionObserver so offscreen cards defer rating fetches until near viewport.
const visibilityCallbacks = new WeakMap()
let ratingObserver = null
const getRatingObserver = () => {
  if (ratingObserver || typeof IntersectionObserver === 'undefined') return ratingObserver
  ratingObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const callback = visibilityCallbacks.get(entry.target)
        visibilityCallbacks.delete(entry.target)
        ratingObserver.unobserve(entry.target)
        callback?.()
      }
    },
    { rootMargin: '200px 0px' },
  )
  return ratingObserver
}
</script>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { Button } from '../ui/button.js'
import { Badge } from '../ui/badge.js'
import StoreIcon from '../icons/StoreIcon.vue'
import { assetUrl } from '../../services/api'
import { addToCart } from '../../services/cartService'
import { getProductRatingSummary } from '../../services/productService'
import { formatPrice } from '../../utils/pricing'
import { animateFlyToCart } from '../../utils/flyToCart'
import { availableVariant, galleryImages, variantPrice } from '../../utils/productDetail'
import { productSlug } from '../../utils/slug'
import { t } from '../../services/i18n'

const props = defineProps({ product: { type: Object, required: true }, showDescription: Boolean })
const router = useRouter()
const destination = computed(() => `/products/${productSlug(props.product)}`)

const variants = computed(() => props.product.variants || [])
const selectedVariant = computed(
  () =>
    variants.value.find(availableVariant) ||
    variants.value.find((variant) => variant.is_active) ||
    variants.value[0] ||
    null,
)

watch(
  () => props.product.id,
  () => {
    feedback.value = ''
  },
)

const imageUrl = computed(() => {
  const image = galleryImages(props.product, selectedVariant.value)[0]
  return image?.image_url || (image?.image_path ? assetUrl(`/storage/${image.image_path}`) : '')
})
const imageFailed = ref(false)
watch(imageUrl, () => {
  imageFailed.value = false
})

const pricing = computed(() => {
  const variant = selectedVariant.value
  const { current, original, discounted } = variantPrice(variant)
  const price = Number.isFinite(original) ? original : 0
  const currentPrice = Number.isFinite(current) ? current : price
  const savings = discounted ? price - currentPrice : 0
  return {
    variant,
    currentPrice,
    originalPrice: price,
    hasDiscount: discounted,
    percentOff: discounted && price > 0 ? Math.round((savings / price) * 100) : 0,
  }
})

const inlineRatingSummary = computed(() => {
  const rawAvg =
    props.product.reviews_avg_rating ?? props.product.average_rating ?? props.product.rating
  const rawCount = props.product.reviews_count ?? props.product.ratings_count
  if (rawAvg !== undefined || rawCount !== undefined) {
    const count = Math.max(0, Number(rawCount) || 0)
    const avg = Number(rawAvg)
    return {
      average: count > 0 && Number.isFinite(avg) ? Number(Math.min(5, Math.max(0, avg)).toFixed(1)) : 0,
      count,
    }
  }
  return null
})
const cardEl = ref(null)
const isVisible = ref(false)
const fetchedRating = ref({ average: 0, count: 0 })
const loadRating = async (productId) => {
  if (!productId || inlineRatingSummary.value || !isVisible.value) return
  const summary = await getProductRatingSummary(productId)
  if (props.product.id === productId) fetchedRating.value = summary
}
watch(
  [() => props.product.id, isVisible],
  ([id, visible], [prevId]) => {
    if (id !== prevId) fetchedRating.value = { average: 0, count: 0 }
    if (visible) void loadRating(id)
  },
  { immediate: true },
)
const ratingSummary = computed(() => inlineRatingSummary.value || fetchedRating.value)
const starFill = (starIndex) =>
  Math.round(Math.max(0, Math.min(1, ratingSummary.value.average - (starIndex - 1))) * 100)

const cart = sharedCart
const refreshCart = syncSharedCart
onMounted(() => {
  subscribeCart()
  const observer = getRatingObserver()
  if (observer && cardEl.value) {
    visibilityCallbacks.set(cardEl.value, () => {
      isVisible.value = true
    })
    observer.observe(cardEl.value)
  } else {
    isVisible.value = true
  }
})
onUnmounted(() => {
  unsubscribeCart()
  if (ratingObserver && cardEl.value) {
    visibilityCallbacks.delete(cardEl.value)
    ratingObserver.unobserve(cardEl.value)
  }
})

const available = computed(() => availableVariant(selectedVariant.value))
const anyAvailable = computed(() => variants.value.some(availableVariant))
const remaining = computed(
  () =>
    Number(selectedVariant.value?.stock_qty || 0) -
    Number(cart.value.find((item) => item.variantId === selectedVariant.value?.id)?.quantity || 0),
)
const canPurchase = computed(() => available.value && remaining.value > 0)
const addLabel = computed(() =>
  t(!anyAvailable.value ? 'cart.outOfStock' : 'productDetail.addToCart'),
)

const feedback = ref('')
const purchase = async (buyNow = false, event = null) => {
  feedback.value = ''
  refreshCart()
  const variant = selectedVariant.value
  if (!variant || !availableVariant(variant) || remaining.value < 1) {
    feedback.value = 'productDetail.stockLimit'
    return
  }
  try {
    addToCart(
      {
        productId: props.product.id,
        variantId: variant.id,
        productName: props.product.name,
        variantName: variant.name,
        imageUrl: imageUrl.value,
        price: pricing.value.currentPrice,
        originalPrice: pricing.value.hasDiscount ? pricing.value.originalPrice : null,
        stockQty: Number(variant.stock_qty),
        quantity: 1,
      },
      { openBag: false },
    )
    refreshCart()
    if (buyNow) {
      await router.push('/checkout')
    } else {
      animateFlyToCart(event?.currentTarget, imageUrl.value)
    }
  } catch {
    feedback.value = 'productDetail.cartError'
  }
}
</script>

<template>
  <article ref="cardEl" class="store-product-card group">
    <RouterLink
      :to="destination"
      class="store-product-image focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-accent"
      :aria-label="product.name"
    >
      <Badge
        v-if="pricing.hasDiscount"
        variant="sale"
        class="absolute left-4 top-4 z-10 px-2.5 tabular-nums"
        >−{{ pricing.percentOff }}%</Badge
      >
      <Badge
        v-else-if="product.is_best_seller"
        variant="outline"
        class="absolute left-4 top-4 z-10 border-line bg-paper px-3 py-1 text-accent"
      >
        {{ t('products.bestSeller') }}
      </Badge>
      <Badge
        v-if="!anyAvailable"
        variant="outline"
        class="absolute bottom-3 left-4 right-4 z-10 w-fit max-w-[calc(100%-2rem)] rounded-full border-line bg-paper px-3 py-1 text-xs leading-tight text-muted"
        >{{ t('cart.outOfStock') }}</Badge
      >
      <img
        v-if="imageUrl && !imageFailed"
        :src="imageUrl"
        :alt="product.name"
        class="max-h-full max-w-full rounded-[15px] object-contain transition-transform duration-200 group-hover:scale-[1.02] motion-reduce:transition-none"
        loading="lazy"
        decoding="async"
        @error="imageFailed = true"
      />
      <div v-else class="flex size-full flex-col items-center justify-center gap-2 text-muted">
        <svg
          class="size-8 fill-none stroke-current stroke-[1.2]"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M4 7h16v14H4zM8 7V5a4 4 0 0 1 8 0v2" />
        </svg>
        <span class="text-xs">{{ t('productDetail.noImage') }}</span>
      </div>
    </RouterLink>
    <div class="store-product-body">
      <h3 class="text-sm font-semibold leading-snug break-words sm:text-base">
        <RouterLink
          :to="destination"
          class="line-clamp-2 hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
          >{{ product.name }}</RouterLink
        >
      </h3>
      <div
        class="flex items-center gap-1.5"
        :aria-label="`${ratingSummary.average.toFixed(1)} / 5 (${ratingSummary.count})`"
      >
        <div class="flex items-center gap-0.5" aria-hidden="true">
          <span v-for="star in 5" :key="star" class="relative inline-block size-3.5 shrink-0">
            <StoreIcon name="star" class="size-3.5 fill-current text-line" />
            <span
              v-if="starFill(star) > 0"
              class="absolute inset-y-0 left-0 overflow-hidden"
              :style="{ width: `${starFill(star)}%` }"
            >
              <StoreIcon name="star" class="size-3.5 fill-current text-amber-500" />
            </span>
          </span>
        </div>
        <span class="text-xs font-semibold text-ink tabular-nums">{{
          ratingSummary.average.toFixed(1)
        }}</span>
        <span class="text-xs text-muted tabular-nums">({{ ratingSummary.count }})</span>
      </div>
      <p
        v-if="showDescription && product.short_description"
        class="line-clamp-2 text-xs leading-relaxed text-muted"
      >
        {{ product.short_description }}
      </p>
      <div class="store-product-purchase">
        <div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <span
            class="text-lg font-bold tabular-nums sm:text-xl"
            :class="pricing.hasDiscount ? 'text-sale' : 'text-accent'"
            >{{ formatPrice(pricing.currentPrice) }}</span
          >
          <s v-if="pricing.hasDiscount" class="text-xs text-muted tabular-nums">{{
            formatPrice(pricing.originalPrice)
          }}</s>
        </div>
        <div class="store-product-actions grid w-full grid-cols-1 gap-1.5 sm:grid-cols-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-auto min-h-9 w-full min-w-0 rounded-full border-line bg-white/90 px-2.5 py-2 text-xs leading-tight text-ink whitespace-normal shadow-[0_2px_8px_rgba(17,17,17,0.06),inset_0_1px_0_rgba(255,255,255,1)] backdrop-blur-md hover:border-ink/25 hover:bg-accent-soft"
            :disabled="!canPurchase"
            :aria-label="addLabel"
            @click="purchase(false, $event)"
          >
            <StoreIcon name="bag" class="size-3.5 shrink-0" />
            <span>{{ addLabel }}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            class="h-auto min-h-9 w-full min-w-0 rounded-full bg-ink px-2.5 py-2 text-xs leading-tight text-white whitespace-normal hover:bg-accent-strong"
            :disabled="!canPurchase"
            @click="purchase(true, $event)"
          >
            {{ t('productDetail.buyNow') }}
          </Button>
        </div>
      </div>
      <p v-if="feedback" class="text-xs text-danger" role="alert">{{ t(feedback) }}</p>
    </div>
  </article>
</template>
