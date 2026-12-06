<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRouter, useRoute } from 'vue-router'
import {
  clearCart,
  getCart,
  mergeCartItem,
  removeFromCart,
  resolveCart,
  updateCartItem,
  updateCartQuantity,
} from './services/cartService'
import { getUser, isAuthenticated, logout } from './services/authService'
import { getProducts } from './services/productService'
import { getCategories } from './services/categoryService'
import { getSettings } from './services/settingsService'
import { assetUrl } from './services/api'
import { locale, setLocale, t } from './services/i18n'
import ShoppingBag from './components/ShoppingBag.vue'
import BottomNav from './components/layout/BottomNav.vue'
import MobileMenu from './components/layout/MobileMenu.vue'
import CountryFlag from './components/icons/CountryFlag.vue'
import StoreFooter from './components/layout/StoreFooter.vue'
import StoreIcon from './components/icons/StoreIcon.vue'
import { categoryImages } from './utils/categoryImages'
import { galleryImages } from './utils/productDetail'
import { productSlug } from './utils/slug'
import { pageTitle } from './utils/pageTitle'

const navType =
  'text-sm leading-normal font-medium no-underline focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent'
const navItemClass = (active) => [
  'inline-flex min-h-10 items-center rounded-full px-4 transition-colors',
  navType,
  active
    ? 'bg-ink font-semibold text-white hover:bg-ink hover:text-white'
    : 'text-muted hover:bg-accent-soft hover:text-ink',
]

const cart = ref([])
const products = ref([])
const categories = ref([])
const siteSettings = ref({})
const logoFailed = ref(false)
watch(
  () => siteSettings.value.site_logo,
  () => {
    logoFailed.value = false
  },
)
const router = useRouter()
const route = useRoute()
const headerSearch = ref(String(route.query.q || ''))
watch(
  () => route.query.q,
  (value) => {
    headerSearch.value = String(value || '')
  },
)
const searchProducts = () =>
  router.push({
    path: '/products',
    query: headerSearch.value.trim() ? { q: headerSearch.value.trim() } : {},
  })
const warnings = ref({})
const itemPendingRemoval = ref(null)
const isBagOpen = ref(false)
const isBagLoading = ref(false)
const bagError = ref('')
let bagReturnFocus
const restoreBagFocus = (event) => {
  event.preventDefault()
  const target = bagReturnFocus?.isConnected
    ? bagReturnFocus
    : document.querySelector('[aria-controls="bag-drawer"]')
  target?.focus()
}
const isProfileOpen = ref(false)
const isCategoryOpen = ref(false)
const isLocaleOpen = ref(false)
const isLoggedIn = ref(isAuthenticated())
const user = ref(getUser())
const refreshCart = () => (cart.value = getCart())
const cartCount = computed(() => cart.value.reduce((total, item) => total + item.quantity, 0))
const cartSubtotal = computed(() =>
  cart.value.reduce(
    (total, item) => total + (item.unavailable ? 0 : item.price * item.quantity),
    0,
  ),
)
const canCheckout = computed(() => cart.value.every((item) => !item.unavailable))
const productFor = (item) => products.value.find((product) => product.id === item.productId)
const productPageName = computed(
  () =>
    products.value.find((product) => productSlug(product) === route.params.slug)?.name ||
    String(route.params.slug || '')
      .replace(/-/g, ' ')
      .replace(/\b[a-z]/g, (letter) => letter.toUpperCase()),
)
const updateDocumentTitle = () => {
  document.title = pageTitle({
    route,
    storeName: siteSettings.value.site_name || 'MongKol',
    productName: productPageName.value,
    translate: t,
  })
}
watch(
  [() => route.path, locale, () => siteSettings.value.site_name, productPageName],
  updateDocumentTitle,
  {
    immediate: true,
  },
)
const variantFor = (item) =>
  productFor(item)?.variants?.find((variant) => variant.id === item.variantId)
const imageUrl = (item) => {
  const product = productFor(item)
  const image = product ? galleryImages(product, variantFor(item))[0] : null
  if (image?.image_url) return image.image_url
  if (image?.image_path) return assetUrl(`/storage/${image.image_path}`)
  return item.imageUrl ? assetUrl(item.imageUrl) : ''
}
const setWarning = (variantId, message) => {
  warnings.value = { ...warnings.value, [variantId]: message }
}
const withStock = (key, stock) => t(key).replace('{stock}', stock)
const requestRemoval = (item) => (itemPendingRemoval.value = item)
const confirmRemoval = () => {
  if (!itemPendingRemoval.value) return
  removeFromCart(itemPendingRemoval.value.variantId)
  itemPendingRemoval.value = null
}
const clearBag = () => {
  clearCart()
  itemPendingRemoval.value = null
}
const changeQuantity = (item, value) => {
  const stock = Number(item.stockQty ?? variantFor(item)?.stock_qty ?? Infinity)
  if (Number(value) > stock) {
    setWarning(item.variantId, withStock('cart.onlyAvailable', stock))
    return
  }
  if (updateCartQuantity(item.variantId, value, stock)) setWarning(item.variantId, '')
}
const changeVariant = (item, variantId) => {
  const variant = productFor(item)?.variants?.find(
    (candidate) => candidate.id === Number(variantId),
  )
  if (!variant || !variant.is_active || Number(variant.stock_qty) <= 0) return
  const variantUpdates = {
    variantId: variant.id,
    variantName: variant.name,
    price: Number(variant.discounted_price ?? variant.price),
    originalPrice:
      Number(variant.price) > Number(variant.discounted_price ?? variant.price)
        ? Number(variant.price)
        : null,
    stockQty: Number(variant.stock_qty),
  }
  const existing = cart.value.find((cartItem) => cartItem.variantId === variant.id)
  if (existing && existing.variantId !== item.variantId) {
    if (!mergeCartItem(item.variantId, variantUpdates, Number(variant.stock_qty))) {
      setWarning(item.variantId, withStock('cart.variantOnlyAvailable', variant.stock_qty))
    }
    return
  }
  updateCartItem(item.variantId, {
    ...variantUpdates,
    quantity: Math.min(item.quantity, Number(variant.stock_qty)),
  })
}
const closeBag = () => {
  isBagOpen.value = false
  itemPendingRemoval.value = null
}
const openBag = async () => {
  if (!isBagOpen.value) bagReturnFocus = document.activeElement
  isBagOpen.value = true
  if (isBagLoading.value) return
  isBagLoading.value = true
  bagError.value = ''
  try {
    await resolveCart()
  } catch {
    bagError.value = t('cart.refreshError')
  } finally {
    isBagLoading.value = false
  }
}
const isHomeActive = computed(() => route.path === '/')
const isProductsActive = computed(
  () =>
    (route.path === '/products' && !route.query.category) || route.path.startsWith('/products/'),
)
const isPromotionsActive = computed(
  () => route.path === '/promotion' || route.path.startsWith('/promotion/'),
)
const isCategoryActive = computed(
  () =>
    isCategoryOpen.value ||
    route.path === '/categories' ||
    (route.path === '/products' && Boolean(route.query.category)),
)
const closeProfile = () => (isProfileOpen.value = false)
const closeCategory = () => (isCategoryOpen.value = false)
const closeLocale = () => (isLocaleOpen.value = false)
watch(
  () => route.fullPath,
  () => closeCategory(),
)
const failedCategoryImages = ref(new Set())
const markCategoryImageFailed = (src) => {
  const next = new Set(failedCategoryImages.value)
  next.add(src)
  failedCategoryImages.value = next
}
const categoryThumb = (category) =>
  categoryImages(category, products.value)
    .map((url) => assetUrl(url))
    .find((src) => src && !failedCategoryImages.value.has(src)) || ''
const allCategoriesThumb = computed(() => {
  for (const product of products.value) {
    if (product.is_active === false) continue
    for (const image of galleryImages(product)) {
      const raw = image.image_url || (image.image_path ? `/storage/${image.image_path}` : '')
      const src = raw ? assetUrl(raw) : ''
      if (src && !failedCategoryImages.value.has(src)) return src
    }
  }
  return ''
})
const selectLocale = (nextLocale) => {
  setLocale(nextLocale)
  closeLocale()
}
const handleAuthUpdate = () => {
  isLoggedIn.value = isAuthenticated()
  user.value = getUser()
}
const userName = computed(() => user.value?.name || user.value?.email || t('profile.account'))
const handleEscape = (event) => {
  if (event.key === 'Escape') {
    closeProfile()
    closeCategory()
    closeLocale()
  }
}
const handleDocumentClick = (event) => {
  if (!event.target.closest('.profile-menu')) closeProfile()
  if (!event.target.closest('.category-menu')) closeCategory()
  if (!event.target.closest('.locale-menu')) closeLocale()
}
const signOut = async () => {
  await logout()
  closeProfile()
  router.push('/')
}

onMounted(async () => {
  refreshCart()
  try {
    ;[products.value, categories.value] = await Promise.all([getProducts(), getCategories()])
  } catch {
    products.value = []
    categories.value = []
  }
  try {
    siteSettings.value = await getSettings()
    const favicon = document.querySelector('link[rel="icon"]')
    if (siteSettings.value.site_favicon) {
      const faviconLink = favicon || document.createElement('link')
      faviconLink.rel = 'icon'
      faviconLink.href = assetUrl(siteSettings.value.site_favicon)
      if (!favicon) document.head.appendChild(faviconLink)
    } else {
      if (favicon) favicon.href = '/favicon.svg'
    }
  } catch {
    updateDocumentTitle()
  }
  window.addEventListener('cart-updated', refreshCart)
  window.addEventListener('cart-item-added', openBag)
  window.addEventListener('shopping-bag-open', openBag)
  window.addEventListener('auth-updated', handleAuthUpdate)
  window.addEventListener('keydown', handleEscape)
  document.addEventListener('click', handleDocumentClick)
})
onUnmounted(() => {
  window.removeEventListener('cart-updated', refreshCart)
  window.removeEventListener('cart-item-added', openBag)
  window.removeEventListener('shopping-bag-open', openBag)
  window.removeEventListener('auth-updated', handleAuthUpdate)
  window.removeEventListener('keydown', handleEscape)
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <a
    href="#main-content"
    class="sr-only fixed left-4 top-4 z-50 rounded-lg bg-accent px-5 py-3 text-white focus:not-sr-only"
    >{{ t('store.skip') }}</a
  >
  <header class="sticky top-0 z-20 border-b border-line bg-paper">
    <div class="store-container store-header-inner">
      <RouterLink
        to="/"
        :class="['flex items-center gap-[0.7rem] text-ink', navType]"
        :aria-label="`${siteSettings.site_name || ''} home`"
      >
        <img
          v-if="siteSettings.site_logo && !logoFailed"
          class="size-12 shrink-0 rounded-full object-contain md:size-14"
          :src="assetUrl(siteSettings.site_logo)"
          :alt="siteSettings.site_name || ''"
          @error="logoFailed = true"
        />
        <span v-else class="text-base font-extrabold tracking-tight md:text-lg">{{
          siteSettings.site_name
        }}</span>
      </RouterLink>
      <form
        class="store-header-search flex min-w-0 items-center overflow-hidden"
        role="search"
        @submit.prevent="searchProducts"
      >
        <label for="header-search" class="sr-only">{{ t('products.search') }}</label>
        <input
          id="header-search"
          v-model="headerSearch"
          type="search"
          :placeholder="t('store.searchPlaceholder')"
          class="min-h-10 w-full min-w-0 bg-transparent pl-4 pr-2 text-sm text-ink placeholder:text-muted/75 outline-none"
        />
        <button
          type="submit"
          :aria-label="t('products.search')"
          class="flex shrink-0 items-center justify-center bg-accent text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
        >
          <svg
            class="size-4 fill-none stroke-current stroke-[1.8]"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 4.5 4.5" />
          </svg>
        </button>
      </form>
      <nav class="store-nav flex items-center gap-2 max-md:hidden" :aria-label="t('nav.more')">
        <RouterLink to="/" :class="navItemClass(isHomeActive)">
          {{ t('nav.home') }}
        </RouterLink>
        <RouterLink to="/products" :class="navItemClass(isProductsActive)">
          {{ t('nav.products') }}
        </RouterLink>
        <RouterLink to="/promotion" :class="navItemClass(isPromotionsActive)">
          {{ t('nav.promotions') }}
        </RouterLink>
        <div class="category-menu relative">
          <button
            :class="[
              'flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border-0 px-4 transition-colors focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              navType,
              isCategoryActive
                ? 'bg-ink font-semibold text-white hover:bg-ink hover:text-white'
                : 'bg-transparent text-muted hover:bg-accent-soft hover:text-ink',
            ]"
            type="button"
            :aria-expanded="isCategoryOpen"
            aria-controls="category-mega-menu"
            aria-haspopup="menu"
            @click.stop="isCategoryOpen = !isCategoryOpen"
          >
            {{ t('nav.category') }}
            <svg
              :class="[
                'h-3 w-3 fill-none stroke-current stroke-[2] transition-transform duration-150 [stroke-linecap:round] [stroke-linejoin:round] motion-reduce:transition-none',
                isCategoryOpen ? 'rotate-180' : '',
              ]"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
      </nav>
      <div class="store-header-actions flex items-center gap-1 max-md:gap-0">
        <div class="locale-menu relative order-0">
          <button
            :class="[
              'flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 border-0 px-2 text-ink transition-colors duration-150 hover:bg-accent-soft focus-visible:outline-solid focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none',
              isLocaleOpen ? 'bg-accent-soft' : 'bg-transparent',
            ]"
            type="button"
            :aria-label="`${t('language.english')} / ${t('language.khmer')}`"
            :aria-expanded="isLocaleOpen"
            aria-controls="locale-menu"
            aria-haspopup="menu"
            @click.stop="isLocaleOpen = !isLocaleOpen"
          >
            <CountryFlag :country="locale === 'km' ? 'kh' : 'us'" class="h-5" />
            <svg
              :class="[
                'h-3 w-3 fill-none stroke-current stroke-[2] transition-transform duration-150 [stroke-linecap:round] [stroke-linejoin:round] motion-reduce:transition-none',
                isLocaleOpen ? 'rotate-180' : '',
              ]"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
          <div
            v-if="isLocaleOpen"
            id="locale-menu"
            class="absolute top-[calc(100%+0.5rem)] right-0 z-30 w-52 overflow-hidden rounded-xl border border-line bg-paper p-1.5"
            role="menu"
            aria-label="Language"
          >
            <button
              :class="[
                'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border-0 px-3 text-left text-sm text-ink transition-colors hover:bg-accent-soft focus-visible:bg-accent-soft focus-visible:outline-none',
                locale === 'en' ? 'bg-accent-soft font-semibold' : 'bg-transparent font-medium',
              ]"
              type="button"
              role="menuitemradio"
              :aria-checked="locale === 'en'"
              @click="selectLocale('en')"
            >
              <CountryFlag country="us" class="h-4 shrink-0" />
              {{ t('language.english') }}
            </button>
            <button
              :class="[
                'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border-0 px-3 text-left text-sm text-ink transition-colors hover:bg-accent-soft focus-visible:bg-accent-soft focus-visible:outline-none',
                locale === 'km' ? 'bg-accent-soft font-semibold' : 'bg-transparent font-medium',
              ]"
              type="button"
              role="menuitemradio"
              :aria-checked="locale === 'km'"
              @click="selectLocale('km')"
            >
              <CountryFlag country="kh" class="h-4 shrink-0" />
              {{ t('language.khmer') }}
            </button>
          </div>
        </div>
        <MobileMenu :is-logged-in="isLoggedIn" @logout="signOut" />
        <div class="profile-menu relative order-1 hidden md:block">
          <button
            :class="[
              'flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-0 p-2 text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-solid focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none',
              isProfileOpen ? 'bg-accent-soft' : 'bg-transparent',
            ]"
            type="button"
            :aria-label="isProfileOpen ? t('profile.closeMenu') : t('profile.openMenu')"
            :aria-expanded="isProfileOpen"
            aria-haspopup="menu"
            @click.stop="isProfileOpen = !isProfileOpen"
          >
            <svg
              class="h-[1.55rem] w-[1.55rem] fill-none stroke-current stroke-[1.7] [stroke-linecap:round] [stroke-linejoin:round]"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20c.8-3.2 3.2-5 7-5s6.2 1.8 7 5" />
            </svg>
          </button>
          <div
            v-if="isProfileOpen"
            class="absolute right-0 top-[calc(100%+0.5rem)] z-30 w-[min(16rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-paper"
            role="menu"
            :aria-label="t('profile.menu')"
          >
            <template v-if="isLoggedIn">
              <div class="border-b border-line px-4 py-3">
                <p class="m-0 text-xs text-muted">{{ t('profile.signedInAs') }}</p>
                <p class="mt-0.5 truncate text-sm font-semibold text-ink" :title="userName">
                  {{ userName }}
                </p>
              </div>
              <div class="grid gap-0.5 p-1.5">
                <RouterLink
                  to="/orders"
                  class="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink no-underline transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  role="menuitem"
                  @click="closeProfile"
                >
                  {{ t('profile.myOrders') }}
                </RouterLink>
                <RouterLink
                  to="/change-password"
                  class="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink no-underline transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  role="menuitem"
                  @click="closeProfile"
                >
                  {{ t('changePassword.title') }}
                </RouterLink>
                <button
                  class="flex min-h-11 w-full cursor-pointer items-center rounded-lg border-0 bg-transparent px-3 text-left text-sm font-medium text-ink transition-colors hover:bg-danger-soft hover:text-danger-strong focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  type="button"
                  role="menuitem"
                  @click="signOut"
                >
                  {{ t('profile.logOut') }}
                </button>
              </div>
            </template>
            <template v-else>
              <div class="border-b border-line px-4 py-3">
                <p class="m-0 text-sm font-semibold text-ink">{{ t('profile.account') }}</p>
                <p class="mt-0.5 mb-0 text-xs text-muted">{{ t('profile.signInToOrders') }}</p>
              </div>
              <div class="grid gap-0.5 p-1.5">
                <RouterLink
                  to="/login"
                  class="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink no-underline transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  role="menuitem"
                  @click="closeProfile"
                >
                  {{ t('profile.logIn') }}
                </RouterLink>
                <RouterLink
                  to="/login?mode=register"
                  class="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink no-underline transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  role="menuitem"
                  @click="closeProfile"
                >
                  {{ t('profile.createAccount') }}
                </RouterLink>
              </div>
            </template>
          </div>
        </div>
        <button
          :class="[
            'relative order-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-0 bg-transparent p-2 text-ink',
            navType,
          ]"
          type="button"
          :aria-expanded="isBagOpen"
          aria-controls="bag-drawer"
          :aria-label="`${t('cart.title')}, ${t(cartCount === 1 ? 'cart.itemCount' : 'cart.itemsCount').replace('{count}', cartCount)}`"
          @click="openBag"
        >
          <StoreIcon name="bag" class="size-6" />
          <span
            v-if="cartCount"
            class="absolute right-0 top-0 flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-full bg-accent p-[0.15rem] text-[0.6rem] leading-none font-bold text-white"
          >
            {{ cartCount }}
          </span>
        </button>
      </div>
    </div>
    <Transition
      enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
      enter-from-class="-translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in motion-reduce:transition-none"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="-translate-y-2 opacity-0"
    >
      <div
        v-if="isCategoryOpen"
        id="category-mega-menu"
        class="category-menu absolute inset-x-0 top-full z-30 border-b border-line bg-paper shadow-[0_18px_36px_-24px_rgba(17,17,17,0.22)]"
        role="menu"
        :aria-label="t('nav.category')"
      >
        <div class="store-container py-3.5 md:py-4">
          <div class="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            <RouterLink
              to="/products"
              class="group flex items-center gap-2.5 rounded-lg px-2 py-1 text-sm font-medium text-ink no-underline transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              role="menuitem"
              @click="closeCategory"
            >
              <span
                class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-accent-soft"
              >
                <img
                  v-if="allCategoriesThumb"
                  :src="allCategoriesThumb"
                  alt=""
                  class="size-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none"
                  @error="markCategoryImageFailed(allCategoriesThumb)"
                />
                <StoreIcon v-else name="grid" class="size-4 text-muted" />
              </span>
              <span class="min-w-0 truncate">{{ t('products.all') }}</span>
            </RouterLink>
            <RouterLink
              v-for="category in categories"
              :key="category.id"
              :to="{ path: '/products', query: { category: category.id } }"
              class="group flex items-center gap-2.5 rounded-lg px-2 py-1 text-sm font-medium text-ink no-underline transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              role="menuitem"
              @click="closeCategory"
            >
              <span
                class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-accent-soft"
              >
                <img
                  v-if="categoryThumb(category)"
                  :src="categoryThumb(category)"
                  alt=""
                  class="size-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none"
                  loading="lazy"
                  @error="markCategoryImageFailed(categoryThumb(category))"
                />
                <StoreIcon v-else name="grid" class="size-4 text-muted" />
              </span>
              <span class="min-w-0 truncate">{{ category.name }}</span>
            </RouterLink>
          </div>
        </div>
      </div>
    </Transition>
  </header>
  <RouterView />

  <StoreFooter :settings="siteSettings" />

  <BottomNav :is-logged-in="isLoggedIn" />

  <ShoppingBag
    :open="isBagOpen"
    :items="cart"
    :products="products"
    :warnings="warnings"
    :pending-removal="itemPendingRemoval"
    :subtotal="cartSubtotal"
    :can-checkout="canCheckout"
    :is-logged-in="isLoggedIn"
    :loading="isBagLoading"
    :error="bagError"
    :image-url="imageUrl"
    @update:open="!$event && closeBag()"
    @close-auto-focus="restoreBagFocus"
    @quantity="changeQuantity"
    @variant="changeVariant"
    @remove="requestRemoval"
    @confirm-removal="confirmRemoval"
    @cancel-removal="itemPendingRemoval = null"
    @clear="clearBag"
    @retry="openBag"
  />
</template>
