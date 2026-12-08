<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ProductReviews from '../components/product/ProductReviews.vue'
import ProductList from '../components/product/ProductList.vue'
import DetailIcon from '../components/icons/StoreIcon.vue'
import { Button } from '../components/ui/button'
import { Skeleton } from '../components/ui/feedback'
import { Badge } from '../components/ui/badge'
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group'
import { FieldSet, FieldLegend, Separator } from '../components/ui/field'
import { addToCart as addItemToCart, getCart } from '../services/cartService'
import { isWishlisted, toggleWishlist } from '../services/wishlistService'
import { assetUrl } from '../services/api'
import { getProducts } from '../services/productService'
import { getSettings } from '../services/settingsService'
import { t } from '../services/i18n'
import {
  activeDiscount,
  activeDiscounts,
  formatExpiry,
  formatPrice,
  promotionKey,
} from '../utils/pricing'
import { productSlug } from '../utils/slug'
import {
  availableVariant,
  optionGroups,
  optionLabel,
  resolveVariant,
  optionAvailable,
  variantPrice,
  galleryImages,
} from '../utils/productDetail'

const route = useRoute()
const router = useRouter()
const goBack = () => {
  if (typeof window !== 'undefined' && window.history.length > 1) router.back()
  else router.push('/products')
}
const product = ref(null)
const products = ref([])
const settings = ref({})
const wishlisted = ref(false)
const syncWishlist = () => {
  wishlisted.value = product.value ? isWishlisted(product.value.id) : false
}
const handleToggleWishlist = () => {
  if (!product.value) return
  wishlisted.value = toggleWishlist(product.value.id)
}
watch(() => product.value?.id, syncWishlist, { immediate: true })
const loading = ref(true)
const error = ref('')
const selections = ref({})
const quantity = ref(1)
const selectedImage = ref(0)
const failedImages = ref(new Set())
const galleryDialog = ref(null)
const optionControls = ref(null)
const cart = ref(getCart())
const purchasing = ref(false)
const feedback = ref('')
const feedbackError = ref(false)
let loadVersion = 0

const variants = computed(() => product.value?.variants || [])
const groups = computed(() => optionGroups(product.value))
const selectedVariant = computed(() => resolveVariant(product.value, selections.value))
const availableVariants = computed(() => variants.value.filter(availableVariant))
const optionPrices = computed(() =>
  Object.fromEntries(
    variants.value.map((variant) => [
      String(variant.id),
      Number.isFinite(variantPrice(variant).current)
        ? formatPrice(variantPrice(variant).current)
        : '—',
    ]),
  ),
)
const remainingStock = computed(() =>
  Math.max(
    0,
    Number(selectedVariant.value?.stock_qty || 0) -
      Number(
        cart.value.find((item) => item.variantId === selectedVariant.value?.id)?.quantity || 0,
      ),
  ),
)
const purchasable = computed(
  () =>
    availableVariant(selectedVariant.value) &&
    remainingStock.value > 0 &&
    Number.isFinite(variantPrice(selectedVariant.value).current),
)
const displayVariant = computed(
  () =>
    selectedVariant.value ||
    [...(availableVariants.value.length ? availableVariants.value : variants.value)].sort(
      (a, b) => variantPrice(a).current - variantPrice(b).current,
    )[0],
)
const price = computed(() => variantPrice(displayVariant.value))
const appliedOffer = computed(() => activeDiscount(product.value, displayVariant.value))
const productOffers = computed(() => {
  const offers = activeDiscounts(product.value)
  const applied = appliedOffer.value && promotionKey(appliedOffer.value)
  return offers
    .slice()
    .sort((a, b) => Number(promotionKey(b) === applied) - Number(promotionKey(a) === applied))
})
const priceRange = computed(
  () =>
    !selectedVariant.value &&
    new Set(availableVariants.value.map((variant) => variantPrice(variant).current)).size > 1,
)
const priceLabel = computed(() =>
  Number.isFinite(price.value.current) ? formatPrice(price.value.current) : '—',
)
const images = computed(() => galleryImages(product.value, selectedVariant.value))
const imageUrl = (image) =>
  image?.image_url || (image?.image_path ? assetUrl(`/storage/${image.image_path}`) : '')
const activeImage = computed(() => imageUrl(images.value[selectedImage.value]))
const imageAvailable = computed(
  () => activeImage.value && !failedImages.value.has(activeImage.value),
)
const imageFailed = (image) => {
  failedImages.value = new Set([...failedImages.value, imageUrl(image)])
}
const chooseImage = (index) => {
  selectedImage.value = (index + images.value.length) % images.value.length
}
const stockLabel = computed(() =>
  !availableVariants.value.length
    ? t('cart.outOfStock')
    : selectedVariant.value && remainingStock.value === 0
      ? t('productDetail.alreadyInBag')
      : selectedVariant.value
        ? t('productDetail.inStock')
        : t('productDetail.availableOptions'),
)
const relatedProducts = computed(() => {
  const categoryId = product.value?.category?.id ?? product.value?.category_id
  return categoryId == null
    ? []
    : products.value
        .filter(
          (item) =>
            item.id !== product.value.id && (item.category?.id ?? item.category_id) === categoryId,
        )
        .slice(0, 4)
})
const descriptionHtml = computed(() =>
  product.value?.description?.replace(/<[^>]*>/g, '').trim() ? product.value.description : '',
)
const descriptionText = computed(() => product.value?.short_description || '')
const hasDescription = computed(() => Boolean(descriptionHtml.value || descriptionText.value))

const selectOption = (group, value) => {
  if (!optionAvailable(product.value, selections.value, group.key, value)) return
  selections.value = { ...selections.value, [group.key]: value }
  quantity.value = 1
  feedback.value = ''
}
const resetOptions = () => {
  selections.value = {}
  feedback.value = ''
  quantity.value = 1
}
watch(
  () => selectedVariant.value?.id,
  () => {
    selectedImage.value = 0
    quantity.value = 1
    feedback.value = ''
  },
)
const refreshCart = () => {
  cart.value = getCart()
}
const changeQuantity = (delta) => {
  quantity.value = Math.max(1, Math.min(remainingStock.value, quantity.value + delta))
  feedback.value = ''
}
const purchase = async (buyNow = false) => {
  if (purchasing.value) return
  feedback.value = ''
  feedbackError.value = true
  refreshCart()
  if (!selectedVariant.value) {
    feedback.value = 'productDetail.selectOptions'
    optionControls.value?.scrollIntoView({ block: 'center' })
    optionControls.value?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
    return
  }
  if (!purchasable.value || quantity.value > remainingStock.value) {
    feedback.value = 'productDetail.stockLimit'
    quantity.value = Math.max(1, remainingStock.value)
    return
  }
  purchasing.value = true
  try {
    await nextTick()
    const variant = selectedVariant.value
    addItemToCart(
      {
        productId: product.value.id,
        variantId: variant.id,
        productName: product.value.name,
        variantName: variant.name,
        imageUrl: activeImage.value,
        price: price.value.current,
        quantity: quantity.value,
      },
      { openBag: !buyNow },
    )
    refreshCart()
    feedbackError.value = false
    feedback.value = 'productDetail.addedToCart'
    quantity.value = Math.max(1, Math.min(quantity.value, remainingStock.value))
    if (buyNow) await router.push('/checkout')
  } catch {
    feedback.value = 'productDetail.cartError'
    feedbackError.value = true
  } finally {
    purchasing.value = false
  }
}
const loadProduct = async () => {
  const version = ++loadVersion
  loading.value = true
  error.value = ''
  selections.value = {}
  quantity.value = 1
  selectedImage.value = 0
  failedImages.value = new Set()
  feedback.value = ''
  galleryDialog.value?.close()
  window.scrollTo(0, 0)
  try {
    const catalog = products.value.length ? products.value : await getProducts()
    if (version !== loadVersion) return
    products.value = catalog
    product.value = catalog.find((item) => productSlug(item) === route.params.slug) || null
    error.value = product.value ? '' : 'productDetail.notFound'
  } catch {
    if (version === loadVersion) error.value = 'productDetail.loadError'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}
onMounted(() => {
  loadProduct()
  getSettings()
    .then((value) => {
      settings.value = value
    })
    .catch(() => {})
  window.addEventListener('cart-updated', refreshCart)
})
onUnmounted(() => {
  loadVersion++
  window.removeEventListener('cart-updated', refreshCart)
})
watch(() => route.params.slug, loadProduct)
</script>

<template>
  <main
    id="main-content"
    tabindex="-1"
    class="store-container store-product-detail pt-4 pb-12 md:pt-6 md:pb-16"
  >
    <div class="mb-3 sm:mb-4">
      <button
        type="button"
        class="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line bg-paper text-ink transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
        :aria-label="t('productDetail.backToShop')"
        @click="goBack"
      >
        <DetailIcon name="back" class="size-5" />
      </button>
    </div>
    <div
      v-if="loading"
      class="grid gap-7 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16"
      aria-busy="true"
      role="status"
      :aria-label="t('productDetail.loading')"
    >
      <Skeleton class="aspect-[6/5] md:aspect-square" />
      <div class="grid content-start gap-5 pt-5">
        <Skeleton class="h-10 w-4/5" />
        <Skeleton class="h-6 w-1/3" />
        <Skeleton class="mt-8 h-14" />
      </div>
    </div>
    <div v-else-if="error" class="py-16 text-center">
      <DetailIcon name="package" class="mx-auto mb-4 size-10 text-muted" />
      <p class="text-muted" role="alert">
        {{ t(error) }}
      </p>
      <button
        type="button"
        class="mt-5 min-h-11 rounded border border-line px-6 font-semibold focus-visible:outline-2 focus-visible:outline-accent"
        @click="loadProduct"
      >
        {{ t('productDetail.retry') }}
      </button>
    </div>
    <template v-else-if="product">
      <section
        class="grid items-start gap-7 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-8 lg:gap-10"
        aria-labelledby="product-title"
      >
        <div class="grid min-w-0 gap-3 md:sticky md:top-40">
          <div
            class="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-accent-soft sm:aspect-square"
          >
            <button
              v-if="imageAvailable"
              type="button"
              class="h-full w-full cursor-zoom-in p-2 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-accent sm:p-3"
              :aria-label="t('productDetail.zoom')"
              @click="galleryDialog.showModal()"
            >
              <img
                :key="activeImage"
                class="h-full w-full object-contain"
                :src="activeImage"
                :alt="product.name"
                @error="imageFailed(images[selectedImage])"
              />
            </button>
            <div
              v-else
              class="flex h-full flex-col items-center justify-center gap-3 text-muted"
              role="img"
              :aria-label="t('productDetail.noImage')"
            >
              <DetailIcon name="image" class="size-12" /><span class="text-sm">{{
                t('productDetail.noImage')
              }}</span>
            </div>
            <button
              type="button"
              :aria-pressed="wishlisted"
              :aria-label="
                t(wishlisted ? 'productDetail.savedToWishlist' : 'productDetail.addToWishlist')
              "
              :title="
                t(wishlisted ? 'productDetail.savedToWishlist' : 'productDetail.addToWishlist')
              "
              class="absolute top-3 right-3 z-10 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border shadow-sm transition-[color,background-color,border-color,transform] duration-150 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sale"
              :class="
                wishlisted
                  ? 'border-sale/30 bg-danger-soft text-sale'
                  : 'border-line bg-paper/90 text-muted backdrop-blur-sm hover:border-sale/40 hover:text-sale'
              "
              @click="handleToggleWishlist"
            >
              <svg
                viewBox="0 0 24 24"
                class="size-5 stroke-current stroke-[1.7]"
                :class="wishlisted ? 'fill-current' : 'fill-none'"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
                />
              </svg>
            </button>
          </div>
          <div
            v-if="images.length > 1"
            class="flex max-w-full gap-2 overflow-x-auto py-1"
            :aria-label="t('productDetail.productImages')"
          >
            <button
              v-for="(image, index) in images"
              :key="`${imageUrl(image)}-${index}`"
              type="button"
              class="flex size-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border bg-paper p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:size-[4.5rem]"
              :class="
                index === selectedImage
                  ? 'border-accent ring-1 ring-accent'
                  : 'border-line hover:border-accent'
              "
              :aria-pressed="index === selectedImage"
              :aria-label="`${t('productDetail.productImages')} ${index + 1}`"
              @click="chooseImage(index)"
            >
              <img
                v-if="imageUrl(image) && !failedImages.has(imageUrl(image))"
                class="h-full w-full object-contain"
                :src="imageUrl(image)"
                :alt="`${product.name} ${index + 1}`"
                @error="imageFailed(image)"
              />
              <DetailIcon v-else name="image" class="size-6 text-muted" />
            </button>
          </div>
        </div>
        <div class="min-w-0 bg-paper md:rounded-2xl md:border md:border-line md:p-6 lg:p-8">
          <div v-if="product.is_best_seller" class="mb-3 flex items-center gap-3">
            <Badge
              variant="outline"
              class="rounded-full border-accent bg-paper px-3 py-1 text-accent"
              >{{ t('products.bestSeller') }}</Badge
            >
          </div>
          <h1
            id="product-title"
            class="!mt-0 !mb-4 !text-[clamp(1.5rem,2.5vw,2rem)] !leading-[1.4] text-balance break-words"
          >
            {{ product.name }}
          </h1>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2" aria-live="polite">
            <span v-if="priceRange" class="text-sm text-muted">{{ t('productDetail.from') }}</span>
            <p class="text-3xl font-semibold text-sale tabular-nums">
              {{ priceLabel }}
            </p>
            <s v-if="price.discounted" class="text-base tabular-nums text-muted">{{
              formatPrice(price.original)
            }}</s>
            <span
              v-if="productOffers.length"
              class="rounded-full bg-sale px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums"
            >
              {{
                (appliedOffer || productOffers[0]).type === 'percentage'
                  ? `−${Number((appliedOffer || productOffers[0]).value)}%`
                  : `−${formatPrice((appliedOffer || productOffers[0]).value)}`
              }}
            </span>
          </div>
          <p
            v-if="product.short_description"
            class="mt-4 line-clamp-3 text-sm leading-7 text-muted"
          >
            {{ product.short_description }}
          </p>
          <div
            v-if="groups.length"
            ref="optionControls"
            class="mt-6 flex scroll-mt-44 flex-col gap-5"
          >
            <button
              v-if="Object.keys(selections).length && groups.length > 1"
              type="button"
              class="flex min-h-11 items-center gap-2 text-xs font-semibold text-muted underline underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
              @click="resetOptions"
            >
              <DetailIcon name="refresh" class="size-4" />
              {{ t('productDetail.resetOptions') }}
            </button>
            <FieldSet
              v-for="group in groups"
              :key="group.key"
              class="min-w-0"
              :aria-describedby="feedbackError && feedback ? 'purchase-feedback' : undefined"
            >
              <FieldLegend class="mb-3 text-sm">{{
                group.label || t('productDetail.options')
              }}</FieldLegend>
              <ToggleGroup
                class="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2.5"
                :model-value="selections[group.key] || ''"
                :aria-label="group.label || t('productDetail.options')"
                :disabled="purchasing"
                @update:model-value="(value) => value && selectOption(group, value)"
              >
                <ToggleGroupItem
                  v-for="option in group.values"
                  :key="option.value"
                  :value="option.value"
                  :disabled="!optionAvailable(product, selections, group.key, option.value)"
                  class="store-detail-option min-h-16 flex-col gap-1 rounded-xl px-3 py-3 text-center hover:border-accent hover:bg-accent-soft hover:text-accent data-[state=on]:border-accent data-[state=on]:bg-accent data-[state=on]:text-white"
                >
                  <span class="break-words">{{ option.label }}</span>
                  <span v-if="group.key === 'variant'" class="text-xs font-medium">{{
                    optionPrices[option.value]
                  }}</span>
                </ToggleGroupItem>
              </ToggleGroup>
            </FieldSet>
          </div>
          <Separator class="mt-6" />
          <div class="store-detail-purchase mt-5" :aria-busy="purchasing">
            <div class="flex items-center justify-between gap-3">
              <span class="hidden text-sm text-muted md:inline">{{ t('cart.quantity') }}</span>
              <div class="grid min-w-0 flex-1 gap-0.5 md:hidden">
                <span class="text-xl font-semibold text-accent tabular-nums">{{ priceLabel }}</span>
              </div>
              <div
                class="flex shrink-0 items-center gap-2"
                role="group"
                :aria-label="t('cart.quantity')"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  class="size-9 rounded-full border-line"
                  :aria-label="t('cart.decreaseQuantity')"
                  :disabled="!purchasable || purchasing || quantity <= 1"
                  @click="changeQuantity(-1)"
                >
                  <DetailIcon name="minus" class="size-4" />
                </Button>
                <span
                  class="min-w-6 text-center text-sm font-semibold tabular-nums"
                  aria-live="polite"
                  >{{ quantity }}</span
                >
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  class="size-9 rounded-full border-line"
                  :aria-label="t('cart.increaseQuantity')"
                  :disabled="!purchasable || purchasing || quantity >= remainingStock"
                  @click="changeQuantity(1)"
                >
                  <DetailIcon name="plus" class="size-4" />
                </Button>
              </div>
            </div>
            <div class="mt-3 grid grid-cols-2 gap-2 md:mt-5 md:gap-3">
              <Button
                type="button"
                variant="outline"
                size="lg"
                class="h-auto min-h-12 w-full min-w-0 rounded-xl border-accent bg-paper px-3 text-sm text-accent whitespace-normal hover:bg-accent hover:text-white"
                :disabled="
                  purchasing || !availableVariants.length || (!!selectedVariant && !purchasable)
                "
                @click="purchase()"
              >
                <DetailIcon
                  :name="feedback === 'productDetail.addedToCart' ? 'check' : 'bag'"
                  data-icon="inline-start"
                />
                {{
                  purchasing
                    ? t('productDetail.working')
                    : !availableVariants.length
                      ? t('cart.outOfStock')
                      : !selectedVariant
                        ? t('store.chooseOptions')
                        : t('productDetail.addToCart')
                }}
              </Button>
              <Button
                type="button"
                size="lg"
                class="h-auto min-h-12 w-full min-w-0 rounded-xl px-3 text-sm whitespace-normal"
                :disabled="
                  purchasing || !availableVariants.length || (!!selectedVariant && !purchasable)
                "
                @click="purchase(true)"
              >
                {{ t('productDetail.buyNow') }}<DetailIcon name="arrow" />
              </Button>
            </div>
          </div>
          <p
            v-if="feedback"
            id="purchase-feedback"
            class="mt-4 flex items-start gap-2 rounded-xl border border-accent bg-paper px-3 py-3 text-sm leading-relaxed text-accent"
            :role="feedbackError ? 'alert' : 'status'"
          >
            <DetailIcon :name="feedbackError ? 'info' : 'check'" class="mt-0.5 size-4 shrink-0" />{{
              t(feedback)
            }}
          </p>
        </div>
      </section>
      <section
        v-if="hasDescription"
        class="mt-10 border-t border-line pt-6 sm:mt-12"
        aria-labelledby="product-description-title"
      >
        <h2 id="product-description-title" class="mb-3 text-base font-semibold text-ink">
          {{ t('productDetail.description') }}
        </h2>
        <div class="max-w-prose pb-5 text-sm leading-7 text-muted">
          <div
            v-if="descriptionHtml"
            class="[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3 [&_img]:max-w-full"
            v-html="descriptionHtml"
          ></div>
          <p v-if="descriptionText" class="whitespace-pre-line">{{ descriptionText }}</p>
        </div>
      </section>
      <ProductReviews :key="product.id" :product-id="product.id" />
      <section
        v-if="relatedProducts.length"
        class="mt-12 border-t border-line pt-7 sm:mt-16"
        aria-labelledby="related-title"
      >
        <h2 id="related-title" class="store-section-title mb-5">
          {{ t('productDetail.similarItems') }}
        </h2>
        <ProductList :products="relatedProducts" />
      </section>
    </template>
    <dialog
      ref="galleryDialog"
      class="fixed inset-0 m-auto h-[min(90dvh,900px)] w-[min(94vw,1100px)] max-w-none rounded-lg bg-paper p-5 backdrop:bg-black/70"
      :aria-label="t('productDetail.zoom')"
      @click="$event.target === galleryDialog && galleryDialog.close()"
    >
      <button
        type="button"
        class="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full border border-line bg-paper focus-visible:outline-2 focus-visible:outline-accent"
        :aria-label="t('productDetail.closeZoom')"
        @click="galleryDialog.close()"
      >
        <DetailIcon name="close" class="size-5" />
      </button>
      <img
        v-if="imageAvailable"
        class="h-full w-full object-contain"
        :src="activeImage"
        :alt="product?.name"
      />
      <div
        v-if="images.length > 1"
        class="absolute inset-x-5 bottom-5 flex items-center justify-between"
      >
        <button
          type="button"
          class="flex size-11 items-center justify-center rounded-full border border-line bg-paper"
          :aria-label="t('productDetail.previousImage')"
          @click="chooseImage(selectedImage - 1)"
        >
          <DetailIcon name="chevron" class="size-5 rotate-180" /></button
        ><span class="rounded-full bg-paper px-3 py-1 text-sm tabular-nums"
          >{{ selectedImage + 1 }} / {{ images.length }}</span
        ><button
          type="button"
          class="flex size-11 items-center justify-center rounded-full border border-line bg-paper"
          :aria-label="t('productDetail.nextImage')"
          @click="chooseImage(selectedImage + 1)"
        >
          <DetailIcon name="chevron" class="size-5" />
        </button>
      </div>
    </dialog>
  </main>
</template>

<style scoped>
.store-detail-option,
.store-detail-purchase button {
  touch-action: manipulation;
  user-select: none;
}
@media (max-width: 767px) {
  .store-detail-purchase {
    position: fixed;
    inset: auto 0 0;
    z-index: 20;
    margin: 0;
    padding: 0.75rem max(1rem, env(safe-area-inset-right))
      calc(0.75rem + env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
    border-top: 1px solid var(--color-line);
    background: white;
  }
}
</style>
