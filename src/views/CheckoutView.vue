<script setup>
import StoreIcon from '../components/icons/StoreIcon.vue'
import CountryFlag from '../components/icons/CountryFlag.vue'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { PopoverRoot, PopoverTrigger, PopoverPortal, PopoverContent } from 'reka-ui'
import { validateSession, getToken } from '../services/authService'
import api from '../services/api'
import { assetUrl } from '../services/api'
import {
  getCart,
  clearCart,
  mergeCartItem,
  removeFromCart,
  resolveCart,
  updateCartItem,
  updateCartQuantity,
} from '../services/cartService'
import {
  canResumeOrderPayment,
  createOrder,
  generateOrderPayment,
  getOrders,
  saveGuestOrder,
  verifyOrderPayment,
} from '../services/orderService'
import { getProducts } from '../services/productService'
import { t } from '../services/i18n'
import { validationErrors, validationMessage as apiError } from '../utils/apiErrors'
import { normalizeCambodianPhone } from '../utils/cambodianPhone'
import { galleryImages, optionLabel } from '../utils/productDetail'
import { Button } from '../components/ui/button.js'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../components/ui/dropdown-menu.js'
import OrderCompleteDialog from '../components/checkout/OrderCompleteDialog.vue'
import CartRowsSkeleton from '../components/CartRowsSkeleton.vue'
import { RadioGroup, RadioGroupItem } from '../components/ui/radio-group.js'
import { getAddresses, deleteAddress } from '../services/addressService'
import {
  CheckoutFeedback,
  Skeleton,
  Empty,
  EmptyTitle,
  EmptyDescription,
} from '../components/ui/feedback.js'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from '../components/ui/alert-dialog.js'

import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '../components/ui/dialog.js'
import {
  FieldSet,
  FieldLegend,
  FieldGroup,
  Field,
  FieldLabel,
  FieldError,
  Separator,
} from '../components/ui/field.js'
import {
  Textarea,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '../components/ui/input.js'

const router = useRouter()
const isLoggedIn = ref(Boolean(getToken()))
const sessionState = ref(isLoggedIn.value ? 'checking' : 'ready')
const isPreparingOrder = ref(false)
let sessionCheck
const enterGuestMode = () => {
  isLoggedIn.value = false
  addresses.value = []
  selectedAddressId.value = 'new'
  addressesError.value = ''
  addressesLoaded.value = true
  isLoadingAddresses.value = false
  sessionState.value = 'ready'
}
const checkSession = () => {
  if (!getToken()) {
    enterGuestMode()
    return Promise.resolve(true)
  }
  if (sessionCheck) return sessionCheck
  sessionState.value = 'checking'
  sessionCheck = (async () => {
    try {
      await validateSession()
      if (checkoutUnmounted) return false
      isLoggedIn.value = true
      sessionState.value = 'ready'
      return true
    } catch (error) {
      if (checkoutUnmounted) return false
      if ([401, 403].includes(error.status)) {
        enterGuestMode()
        return true
      }
      sessionState.value = 'unavailable'
      return false
    } finally {
      sessionCheck = undefined
    }
  })()
  return sessionCheck
}
const handleAuthChange = () => {
  const hasToken = Boolean(getToken())
  if (!hasToken) {
    enterGuestMode()
  } else if (!isLoggedIn.value) {
    isLoggedIn.value = true
    void loadAddresses()
  }
}
const retrySession = async () => {
  if (await checkSession()) {
    const tasks = [refreshCheckoutCart(), loadProducts(), loadLogistics()]
    if (isLoggedIn.value) tasks.push(loadAddresses())
    await Promise.all(tasks)
  }
}

const checkoutPageClass = 'store-container pt-8 pb-16'
const checkoutCardClass =
  'grid min-w-0 gap-5 rounded-2xl border border-line bg-paper p-5 shadow-[0_6px_24px_rgba(17,17,17,0.06)] sm:p-6'
const sectionLabelClass = 'm-0 text-lg font-semibold tracking-tight text-ink'
const optionClass =
  'grid min-h-20 cursor-pointer grid-cols-[auto_2.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-accent-soft/70 p-4 ring-1 ring-transparent transition-[background-color,box-shadow] duration-200 ease-[cubic-bezier(0.2,0.7,0.2,1)] hover:bg-accent-soft has-[:checked]:bg-paper has-[:checked]:ring-ink/70'
const optionImageClass = 'h-10 w-11 object-contain'
const summaryRowClass = 'flex items-center justify-between gap-3'
const summaryLabelClass = 'text-sm text-muted'
const summaryValueClass = 'text-base font-semibold text-sale'
const failedImages = ref(new Set())
const cart = ref(getCart())
const refreshCart = () => (cart.value = getCart())
const canCheckout = ref(true)
const unavailableItems = computed(() => cart.value.filter((item) => item.unavailable))
const products = ref([])
const productsError = ref('')
const isLoadingProducts = ref(false)
const cartError = ref('')
const isRefreshingCart = ref(false)
const logistics = ref([])
const selectedLogisticId = ref('')
const isLoadingLogistics = ref(true)
const logisticsError = ref('')
const isSubmitted = ref(false)
const isSubmitting = ref(false)
const isVerifying = ref(false)
const paymentCompleted = ref(false)
const paymentExpired = ref(false)
const paymentDetails = ref(null)
const paymentAction = ref('')
const remainingSeconds = ref(0)
const countdownDuration = ref(1)
let countdownTimer
const qrTimeUp = computed(() => paymentDetails.value !== null && remainingSeconds.value === 0)
const isMobileDevice =
  typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
const canOpenAbaApp = computed(
  () =>
    isMobileDevice &&
    isSubmitted.value &&
    !paymentCompleted.value &&
    !paymentExpired.value &&
    !qrTimeUp.value &&
    typeof paymentDetails.value?.deeplink_url === 'string' &&
    paymentDetails.value.deeplink_url.startsWith('abamobilebank://ababank.com?type=payway&qrcode='),
)
const paymentStatusMessage = computed(() => {
  if (paymentAction.value === 'rqpay') return t('checkout.paymentRequested')
  if (paymentAction.value === 'processing-payment') return t('checkout.paymentProcessing')
  if (qrTimeUp.value) return t('checkout.qrChecking')
  return t('checkout.waitingPayment')
})
const countdownLabel = computed(() => {
  const minutes = Math.floor(remainingSeconds.value / 60)
    .toString()
    .padStart(2, '0')
  const seconds = (remainingSeconds.value % 60).toString().padStart(2, '0')
  return minutes + ':' + seconds
})
const countdownProgress = computed(() =>
  Math.min(100, (remainingSeconds.value / countdownDuration.value) * 100),
)
const startPaymentCountdown = (expiresAt) => {
  clearInterval(countdownTimer)
  const deadline = Date.parse(expiresAt)
  const update = () => {
    remainingSeconds.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
    if (remainingSeconds.value === 0) clearInterval(countdownTimer)
  }
  update()
  countdownDuration.value = Math.max(1, remainingSeconds.value)
  if (remainingSeconds.value > 0) countdownTimer = setInterval(update, 1000)
}
let paymentPollTimer
let paymentCheckController
let paymentSession = 0
let checkoutUnmounted = false

const stopPaymentPolling = () => {
  paymentSession += 1
  clearInterval(countdownTimer)
  clearTimeout(paymentPollTimer)
  paymentPollTimer = undefined
  paymentCheckController?.abort()
  paymentCheckController = undefined
  isVerifying.value = false
}

const schedulePaymentCheck = (delay = 3000) => {
  clearTimeout(paymentPollTimer)
  if (isSubmitted.value && !paymentCompleted.value && !paymentExpired.value) {
    paymentPollTimer = setTimeout(checkPayment, delay)
  }
}
const PENDING_ORDER_KEY = 'mongkol_pending_order'
const PENDING_ORDER_TTL_MS = 2 * 60 * 1000
const readPendingOrder = () => {
  try {
    const raw = localStorage.getItem(PENDING_ORDER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.id || Date.now() - Number(parsed.savedAt || 0) > PENDING_ORDER_TTL_MS) {
      localStorage.removeItem(PENDING_ORDER_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}
const savePendingOrder = (pending) => {
  try {
    if (!pending?.id) {
      localStorage.removeItem(PENDING_ORDER_KEY)
      return
    }
    localStorage.setItem(
      PENDING_ORDER_KEY,
      JSON.stringify({
        id: pending.id,
        order_number: pending.order_number || `#${pending.id}`,
        total_amount: pending.total_amount ?? Number(total.value.toFixed(2)),
        savedAt: Date.now(),
      }),
    )
  } catch {
    // Ignore storage errors in private browsing.
  }
}
const errorMessage = ref('')
const paymentQrImage = ref('')
const paymentWarning = ref('')
const order = ref(readPendingOrder())
let orderSavedAt = Number(order.value?.savedAt || 0)
const clearPendingOrder = () => {
  order.value = null
  orderSavedAt = 0
  savePendingOrder(null)
}
const hasActivePendingOrder = () => {
  if (!orderIdFrom(order.value)) return false
  if (orderSavedAt > 0 && Date.now() - orderSavedAt > PENDING_ORDER_TTL_MS) {
    clearPendingOrder()
    return false
  }
  return true
}
const form = ref({ name: '', phone: '', address: '', city: '', note: '' })
const addresses = ref([])
const addressesLoaded = ref(false)
const addressPickerOpen = ref(false)
const pendingAddressId = ref('new')
const fieldErrors = ref({})
const addressFields = ['name', 'phone', 'city', 'address', 'note']
const clearFieldError = (field) => {
  delete fieldErrors.value[field]
}
const normalizeCheckoutPhone = (value) => {
  const direct = normalizeCambodianPhone(value)
  if (direct) return direct
  const trimmed = String(value ?? '').trim()
  return /^[1-9]/.test(trimmed) ? normalizeCambodianPhone(`+855${trimmed}`) : null
}
const focusNewAddress = async () => {
  await nextTick()
  document.getElementById('checkout-phone')?.focus()
}
const openAddressPicker = () => {
  pendingAddressId.value = selectedAddressId.value
  addressPickerOpen.value = true
}
const applyAddressSelection = () => {
  selectAddress(pendingAddressId.value)
  addressPickerOpen.value = false
}
const restorePickerFocus = (event) => {
  event.preventDefault()
  document
    .getElementById(selectedAddressId.value === 'new' ? 'checkout-phone' : 'change-delivery-address')
    ?.focus()
}
const useNewAddress = async () => {
  if (isSubmitting.value || isDeletingAddress.value) return
  selectAddress('new')
  await focusNewAddress()
}
const focusAddressError = async () => {
  if (selectedAddressId.value !== 'new') {
    newAddressDraft.value = { ...form.value }
    selectedAddressId.value = 'new'
  }
  await nextTick()
  document
    .getElementById(`checkout-${addressFields.find((field) => fieldErrors.value[field])}`)
    ?.focus()
}
const validateAddress = () => {
  const errors = {}
  for (const field of addressFields) {
    const value = form.value[field].trim()
    const limit = field === 'note' ? 1000 : field === 'phone' ? 30 : 255
    if (field !== 'note' && field !== 'name' && !value)
      errors[field] = t(`checkout.invalid${field[0].toUpperCase()}${field.slice(1)}`)
    else if (value.length > limit)
      errors[field] = t('checkout.fieldTooLong').replace('{limit}', limit)
  }
  if (form.value.phone && !normalizeCheckoutPhone(form.value.phone))
    errors.phone = t('checkout.invalidPhone')
  fieldErrors.value = errors
  return !Object.keys(errors).length
}

const selectedAddressId = ref('new')
const selectedAddress = computed(() =>
  addresses.value.find((item) => String(item.id) === selectedAddressId.value),
)
const newAddressDraft = ref({ ...form.value })
const isLoadingAddresses = ref(isLoggedIn.value)
const addressesError = ref('')
const addressToDelete = ref(null)
const isDeletingAddress = ref(false)
const deleteAddressError = ref('')
let deleteFocusId
const requestDeleteAddress = (address) => {
  deleteFocusId = `delete-address-${address.id}`
  addressToDelete.value = address
  deleteAddressError.value = ''
}
const restoreAddressFocus = (event) => {
  event.preventDefault()
  const target =
    document.getElementById(deleteFocusId) ||
    document.getElementById(`saved-address-${selectedAddressId.value}`) ||
    document.querySelector('input[autocomplete="name"]')
  target?.focus()
}

const confirmDeleteAddress = async () => {
  if (!addressToDelete.value || isDeletingAddress.value) return
  const id = addressToDelete.value.id
  isDeletingAddress.value = true
  deleteAddressError.value = ''
  try {
    await deleteAddress(id)
    if (checkoutUnmounted) return
    addresses.value = addresses.value.filter((address) => address.id !== id)
    if (selectedAddressId.value === String(id))
      selectAddress(addresses.value.length ? String(addresses.value[0].id) : 'new')
    if (pendingAddressId.value === String(id))
      pendingAddressId.value = String(addresses.value[0]?.id ?? 'new')
    addressToDelete.value = null
  } catch (error) {
    deleteAddressError.value = apiError(error, t('checkout.deleteAddressError'))
  } finally {
    isDeletingAddress.value = false
  }
}

const closeDeleteDialog = (open) => {
  if (!open && !isDeletingAddress.value) {
    addressToDelete.value = null
    deleteAddressError.value = ''
  }
}

const selectAddress = (value) => {
  const address = addresses.value.find((item) => String(item.id) === String(value))
  if (value !== 'new' && !address) return
  if (selectedAddressId.value === 'new') newAddressDraft.value = { ...form.value }
  fieldErrors.value = {}
  selectedAddressId.value = String(value)
  form.value =
    value === 'new'
      ? { ...newAddressDraft.value }
      : {
          name: address.name || '',
          phone: address.phone || '',
          address: address.address || '',
          city: address.city || '',
          note: address.note || '',
        }
}

const loadAddresses = async () => {
  isLoadingAddresses.value = true
  addressesError.value = ''
  try {
    const result = await getAddresses()
    if (checkoutUnmounted) return
    addresses.value = result
    const current = result.find((item) => String(item.id) === selectedAddressId.value)
    if (current) selectAddress(selectedAddressId.value)
    else if (!addressesLoaded.value && !Object.values(form.value).some((value) => value.trim()))
      selectAddress(result.length ? String(result[0].id) : 'new')
    else selectAddress('new')
  } catch {
    if (checkoutUnmounted) return
    selectAddress('new')
    addresses.value = []
    addressesError.value = t('checkout.addressLoadError')
  } finally {
    addressesLoaded.value = true
    isLoadingAddresses.value = false
  }
}
const abaKhqrLogo = '/payment-abakhqr.webp'
const cambodiaProvinces = [
  'Banteay Meanchey',
  'Battambang',
  'Kampong Cham',
  'Kampong Chhnang',
  'Kampong Speu',
  'Kampong Thom',
  'Kampot',
  'Kandal',
  'Kep',
  'Koh Kong',
  'Kratie',
  'Mondulkiri',
  'Oddar Meanchey',
  'Pailin',
  'Phnom Penh',
  'Prey Veng',
  'Preah Sihanouk',
  'Preah Vihear',
  'Pursat',
  'Ratanakiri',
  'Siem Reap',
  'Stung Treng',
  'Svay Rieng',
  'Takeo',
  'Tboung Khmum',
]
const provinceOpen = ref(false)
const provinceQuery = ref('')
const filteredProvinces = computed(() => {
  const query = provinceQuery.value.trim().toLowerCase()
  if (!query) return cambodiaProvinces
  return cambodiaProvinces.filter((province) => province.toLowerCase().includes(query))
})
const selectProvince = (province) => {
  form.value.city = province
  clearFieldError('city')
  provinceQuery.value = ''
  provinceOpen.value = false
}

const selectedLogistic = computed(() =>
  logistics.value.find((logistic) => String(logistic.id) === String(selectedLogisticId.value)),
)
const subtotal = computed(() =>
  cart.value.reduce(
    (total, item) => total + (item.unavailable ? 0 : Number(item.price) * item.quantity),
    0,
  ),
)
const deliveryFee = computed(() => Number(selectedLogistic.value?.price || 0))
const total = computed(() => subtotal.value + deliveryFee.value)
const productFor = (item) => products.value.find((product) => product.id === item.productId)
const variantFor = (item) =>
  productFor(item)?.variants?.find((variant) => variant.id === item.variantId)
const imageUrl = (item) => {
  const product = productFor(item)
  const image = product ? galleryImages(product, variantFor(item))[0] : null
  if (image?.image_url) return image.image_url
  if (image?.image_path) return assetUrl(`/storage/${image.image_path}`)
  return item.imageUrl ? assetUrl(item.imageUrl) : ''
}
const variantsFor = (item) =>
  productFor(item)?.variants?.length
    ? productFor(item).variants
    : [
        {
          id: item.variantId,
          name: item.variantName,
          is_active: true,
          stock_qty: item.stockQty,
        },
      ]
const selectedVariantLabel = (item) => {
  const current = variantsFor(item).find((variant) => String(variant.id) === String(item.variantId))
  return optionLabel(productFor(item), current?.name ?? item.variantName)
}
const lineTotal = (item) => Number(item.price) * item.quantity
const formatPrice = (price) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(price)

const itemToRemoveId = ref(null)
const removeCartItem = (item) => {
  removeFromCart(item.variantId)
  cart.value = getCart()
  itemToRemoveId.value = null
}

const changeQuantity = (item, value) => {
  const stock = Number(variantFor(item)?.stock_qty ?? Infinity)
  if (updateCartQuantity(item.variantId, value, stock)) cart.value = getCart()
}

const changeVariant = (item, variantId) => {
  const variant = productFor(item)?.variants?.find(
    (candidate) => candidate.id === Number(variantId),
  )
  if (!variant || !variant.is_active || Number(variant.stock_qty) <= 0) return
  const existing = cart.value.find((cartItem) => cartItem.variantId === variant.id)
  if (existing && existing.variantId !== item.variantId) {
    if (
      mergeCartItem(
        item.variantId,
        {
          variantId: variant.id,
          variantName: variant.name,
          price: Number(variant.discounted_price ?? variant.price),
        },
        Number(variant.stock_qty),
      )
    ) {
      cart.value = getCart()
    }
    return
  }
  updateCartItem(item.variantId, {
    variantId: variant.id,
    variantName: variant.name,
    price: Number(variant.discounted_price ?? variant.price),
    quantity: Math.min(item.quantity, Number(variant.stock_qty)),
  })
  cart.value = getCart()
}

const loadLogistics = async () => {
  isLoadingLogistics.value = true
  logisticsError.value = ''
  try {
    const payload = await api.request('/api/logistics')
    logistics.value = Array.isArray(payload) ? payload : payload.data || []
    selectedLogisticId.value = logistics.value[0]?.id || ''
  } catch {
    logisticsError.value = t('checkout.deliveryLoadError')
  } finally {
    isLoadingLogistics.value = false
  }
}

const loadProducts = async () => {
  isLoadingProducts.value = true
  productsError.value = ''
  try {
    products.value = await getProducts()
  } catch {
    productsError.value = t('checkout.productsLoadError')
  } finally {
    isLoadingProducts.value = false
  }
}

const refreshCheckoutCart = async () => {
  isRefreshingCart.value = true
  cartError.value = ''
  try {
    await resolveCurrentCart()
  } catch (error) {
    canCheckout.value = false
    cartError.value = apiError(error, t('checkout.cartRefreshError'))
  } finally {
    isRefreshingCart.value = false
  }
}

const orderIdFrom = (payload) =>
  payload?.id || payload?.order_id || payload?.data?.id || payload?.data?.order_id

const restoreCheckoutFocus = (event) => {
  event.preventDefault()
  const button = document.getElementById('checkout-payment-button')
  const target =
    button && !button.disabled ? button : document.querySelector('[aria-controls="bag-drawer"]')
  target?.focus()
}

const closePaymentModal = () => {
  stopPaymentPolling()
  isSubmitted.value = false
  paymentCompleted.value = false
  paymentExpired.value = false
  paymentAction.value = ''
  paymentWarning.value = ''
  paymentDetails.value = null
  remainingSeconds.value = 0
  if (paymentQrImage.value) {
    URL.revokeObjectURL(paymentQrImage.value)
    paymentQrImage.value = ''
  }
}

const handlePaymentDialogOpen = (open) => {
  if (!open) closePaymentModal()
}

const resolveCurrentCart = async () => {
  const resolved = await resolveCart()
  refreshCart()
  canCheckout.value = resolved.can_checkout

  if (!resolved.can_checkout) {
    errorMessage.value = t('checkout.cartChanged')
  }
}

const submitOrder = async () => {
  if (isPreparingOrder.value || isSubmitting.value || isSubmitted.value) return
  isPreparingOrder.value = true
  try {
    await prepareOrder()
  } finally {
    isPreparingOrder.value = false
  }
}

const startOrderPayment = async () => {
  const orderId = orderIdFrom(order.value)
  if (!orderId || checkoutUnmounted) return
  stopPaymentPolling()
  errorMessage.value = ''
  paymentWarning.value = ''
  paymentCompleted.value = false
  paymentExpired.value = false
  paymentAction.value = ''
  paymentDetails.value = null
  paymentQrImage.value = ''
  isSubmitted.value = true
  const session = paymentSession
  try {
    const payment = await generateOrderPayment(orderId)
    if (!isSubmitted.value || session !== paymentSession) return
    paymentDetails.value = payment
    paymentQrImage.value = payment.qr_image
    startPaymentCountdown(payment.expires_at)
    schedulePaymentCheck()
    if (canOpenAbaApp.value) {
      try {
        window.location.assign(payment.deeplink_url)
      } catch {
        // Browsers may require a direct tap; keep the QR and app button available.
      }
    }
  } catch (error) {
    if (!isSubmitted.value || session !== paymentSession) return
    if (
      [404, 409, 422].includes(error?.status) ||
      /expired|not pending/i.test(error?.message || '')
    ) {
      clearPendingOrder()
      paymentExpired.value = true
    }
    errorMessage.value = apiError(error, t('checkout.khqrError'))
  }
}

const prepareOrder = async () => {
  if (!(await checkSession())) return
  if (isSubmitting.value || isLoadingAddresses.value || isDeletingAddress.value) return
  errorMessage.value = ''
  if (hasActivePendingOrder()) {
    const existingOrderId = orderIdFrom(order.value)
    if (typeof router?.push === 'function') {
      await router.push({
        name: 'checkout-payment',
        params: { orderId: existingOrderId },
        state: {
          orderNumber: order.value?.order_number || `#${existingOrderId}`,
          amount: Number(total.value.toFixed(2)),
        },
      })
      return
    }
    isSubmitting.value = true
    try {
      await startOrderPayment()
    } finally {
      isSubmitting.value = false
    }
    return
  }
  if (!validateAddress()) {
    await focusAddressError()
    return
  }
  try {
    await resolveCurrentCart()
    cartError.value = ''
  } catch (error) {
    canCheckout.value = false
    cartError.value = apiError(error, t('checkout.cartRefreshError'))
    return
  }
  if (
    !cart.value.length ||
    !canCheckout.value ||
    isSubmitting.value ||
    isLoadingAddresses.value ||
    isDeletingAddress.value ||
    isRefreshingCart.value ||
    isLoadingLogistics.value ||
    !selectedLogistic.value
  )
    return
  errorMessage.value = ''
  isSubmitting.value = true
  try {
    if (checkoutUnmounted) return
    const normalizedPhone = normalizeCheckoutPhone(form.value.phone)
    const createdOrder = await createOrder({
      name: form.value.name.trim() || normalizedPhone,
      phone: normalizedPhone,
      address: form.value.address.trim(),
      city: form.value.city.trim(),
      note: form.value.note.trim() || null,
      order_number: '',
      logistic_id: Number(selectedLogisticId.value),
      total_amount: Number(total.value.toFixed(2)),
      subtotal_amount: Number(subtotal.value.toFixed(2)),
      shipping_cost: Number(deliveryFee.value.toFixed(2)),
      payment_status: 'pending',
      shipping_status: 'pending',
      items: cart.value.map((item) => ({
        product_variant_id: Number(item.variantId),
        quantity: Number(item.quantity),
      })),
    })
    if (checkoutUnmounted) return
    const orderId = orderIdFrom(createdOrder)
    if (!orderId) throw new Error(t('checkout.missingOrderId'))
    order.value = createdOrder?.data || createdOrder
    orderSavedAt = Date.now()
    if (!isLoggedIn.value) {
      saveGuestOrder({
        id: orderId,
        order_number: order.value?.order_number || `#${orderId}`,
        created_at: order.value?.created_at || new Date().toISOString(),
        payment_status: order.value?.payment_status || 'pending',
        shipping_status: order.value?.shipping_status || 'pending',
        total_amount: order.value?.total_amount ?? Number(total.value.toFixed(2)),
        subtotal_amount: order.value?.subtotal_amount ?? Number(subtotal.value.toFixed(2)),
        shipping_cost: order.value?.shipping_cost ?? Number(deliveryFee.value.toFixed(2)),
        logistic: order.value?.logistic || selectedLogistic.value?.name || '',
        items:
          Array.isArray(order.value?.items) && order.value.items.length
            ? order.value.items
            : cart.value.map((item) => ({
                product_id: item.productId,
                name: item.name || productFor(item)?.name || '',
                variant_name: selectedVariantLabel(item),
                price: Number(item.price || 0),
                quantity: Number(item.quantity || 0),
              })),
      })
    }
    savePendingOrder({
      id: orderId,
      order_number: order.value?.order_number || `#${orderId}`,
      total_amount: order.value?.total_amount ?? Number(total.value.toFixed(2)),
    })
    if (typeof router?.push === 'function') {
      await router.push({
        name: 'checkout-payment',
        params: { orderId },
        state: {
          orderNumber: order.value?.order_number || `#${orderId}`,
          amount: Number(total.value.toFixed(2)),
        },
      })
      return
    }
    await startOrderPayment()
  } catch (error) {
    if (checkoutUnmounted) return
    if (
      isLoggedIn.value &&
      typeof router?.push === 'function' &&
      ([409, 422, 429].includes(error?.status) || /pending checkout/i.test(error?.message || ''))
    ) {
      try {
        const existingOrders = await getOrders()
        const pending = existingOrders.find(canResumeOrderPayment)
        if (pending && !checkoutUnmounted) {
          order.value = pending
          orderSavedAt = Date.now()
          savePendingOrder(pending)
          await router.push({
            name: 'checkout-payment',
            params: { orderId: pending.id },
            state: {
              orderNumber: pending.order_number || `#${pending.id}`,
              amount: Number(pending.total_amount ?? total.value),
            },
          })
          return
        }
      } catch {
        // Fall through to normal error handling.
      }
    }
    const errors = validationErrors(error)
    for (const field of addressFields) if (errors[field]) fieldErrors.value[field] = errors[field]
    if (Object.keys(fieldErrors.value).length) {
      errorMessage.value = apiError(error, t('checkout.checkAddress'))
      isSubmitting.value = false
      await focusAddressError()
    } else if (error?.status === 409 && error?.message) {
      errorMessage.value = error.message
    } else errorMessage.value = apiError(error, t('checkout.orderCreateError'))
  } finally {
    isSubmitting.value = false
  }
}

const checkPayment = async () => {
  const orderId = orderIdFrom(order.value)
  if (
    !isSubmitted.value ||
    !orderId ||
    isVerifying.value ||
    paymentCompleted.value ||
    paymentExpired.value
  )
    return
  clearTimeout(paymentPollTimer)
  const session = paymentSession
  const controller = new AbortController()
  paymentCheckController = controller
  isVerifying.value = true
  let nextCheckDelay = 3000

  try {
    const result = await verifyOrderPayment(orderId, { signal: controller.signal })
    if (!isSubmitted.value || session !== paymentSession) return
    errorMessage.value = ''
    paymentWarning.value = ''

    paymentAction.value = result.action || ''

    if (result.success === true && result.status === 'paid') {
      clearCart()
      clearPendingOrder()
      paymentCompleted.value = true
      stopPaymentPolling()
    } else if (result.status === 'expired') {
      clearPendingOrder()
      paymentExpired.value = true
      remainingSeconds.value = 0
      paymentQrImage.value = ''
      paymentWarning.value = t('checkout.qrExpiredStartNew')
      stopPaymentPolling()
    }
  } catch (error) {
    if (!isSubmitted.value || session !== paymentSession || error.name === 'AbortError') return
    if ([401, 403, 404, 409, 422].includes(error.status)) {
      if ([404, 409, 422].includes(error.status)) clearPendingOrder()
      errorMessage.value = apiError(error, t('checkout.paymentCheckError'))
      paymentDetails.value = null
      paymentQrImage.value = ''
      stopPaymentPolling()
    } else {
      nextCheckDelay = error.status === 429 ? 30000 : 3000
      errorMessage.value =
        error.status === 429
          ? t('checkout.paymentRateLimited')
          : t('checkout.paymentUnavailableRetry')
    }
  } finally {
    if (session === paymentSession) {
      paymentCheckController = undefined
      isVerifying.value = false
      schedulePaymentCheck(nextCheckDelay)
    }
  }
}

onMounted(async () => {
  window.addEventListener('auth-updated', handleAuthChange)
  window.addEventListener('storage', handleAuthChange)
  window.addEventListener('cart-updated', refreshCart)
  window.addEventListener('storage', refreshCart)
  await retrySession()
})

onUnmounted(() => {
  checkoutUnmounted = true
  isSubmitted.value = false
  stopPaymentPolling()
  window.removeEventListener('auth-updated', handleAuthChange)
  window.removeEventListener('storage', handleAuthChange)
  window.removeEventListener('cart-updated', refreshCart)
  window.removeEventListener('storage', refreshCart)
  if (paymentQrImage.value) URL.revokeObjectURL(paymentQrImage.value)
})
</script>

<template>
  <main id="main-content" tabindex="-1" :class="checkoutPageClass">
    <div class="mb-9 flex flex-wrap items-end justify-between gap-4">
      <div class="store-page-heading">
        <h1
          class="m-0 text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-tight tracking-tight text-ink"
        >
          {{ t('checkout.title') }}
        </h1>
      </div>
    </div>

    <OrderCompleteDialog
      :open="isSubmitted && paymentCompleted"
      :order-number="order?.order_number || `#${orderIdFrom(order)}`"
      :amount="formatPrice(paymentDetails?.amount ?? order?.total_amount ?? total)"
      :is-logged-in="isLoggedIn"
      @close="closePaymentModal"
      @close-auto-focus="restoreCheckoutFocus"
    />
    <Dialog :open="isSubmitted && !paymentCompleted" @update:open="handlePaymentDialogOpen">
      <DialogContent
        class="max-w-[460px] gap-0 rounded-[18px] bg-white p-[24px] font-sans text-[#314865] max-xs:p-4"
        @close-auto-focus="restoreCheckoutFocus"
      >
        <header v-if="!paymentCompleted" class="flex items-center gap-[14px] max-xs:gap-2">
          <DialogClose as-child>
            <button
              class="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md border-0 bg-[#f0f1f2] p-[10px] text-[#5c6470] focus-visible:outline-solid focus-visible:outline-[2px] focus-visible:outline-offset-[3px] focus-visible:outline-aba"
              type="button"
              :aria-label="t('checkout.closeDialog')"
            >
              <svg
                class="h-6 w-6 fill-none stroke-current stroke-[2.5]"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="m14 7-5 5 5 5" />
              </svg>
            </button>
          </DialogClose>
          <DialogTitle
            id="payment-modal-title"
            class="m-0 font-sans text-[22px] leading-[1.2] font-semibold text-[#314865] max-xs:text-[18px]"
          >
            ABA KHQR
          </DialogTitle>
          <DialogDescription class="sr-only">{{ t('checkout.scanWithApp') }}</DialogDescription>
          <div
            v-if="paymentDetails && !paymentCompleted"
            class="ml-auto flex items-center gap-[9px] text-base font-semibold text-[#333] tabular-nums max-xs:gap-[6px] max-xs:text-[14px]"
            role="timer"
            aria-label="Time left to scan QR"
            aria-live="off"
          >
            <span
              class="relative h-[26px] w-[26px] flex-[0_0_26px] rounded-full bg-[conic-gradient(#21b9cd_var(--progress),#e8edef_0)] after:absolute after:inset-[5px] after:rounded-full after:bg-white after:content-['']"
              :style="{ '--progress': countdownProgress + '%' }"
              aria-hidden="true"
            ></span>
            <span>{{ countdownLabel }}</span>
          </div>
        </header>
        <Transition name="payment-step" mode="out-in">
          <div key="scan" class="pt-4 text-center">
            <div
              v-if="paymentDetails && !paymentExpired && !qrTimeUp"
              class="mx-auto mt-[30px] mb-6 w-[260px] max-w-full overflow-hidden rounded-[20px] bg-white text-left shadow-[0_8px_24px_#00000012]"
            >
              <div
                class="relative flex h-11 items-center justify-center bg-[#e21a1a] after:absolute after:top-full after:right-0 after:border-t-[18px] after:border-t-[#e21a1a] after:border-l-[18px] after:border-l-transparent after:content-['']"
              >
                <img src="/aba-khqr-header.svg" alt="KHQR" width="60" height="14" />
              </div>
              <div class="border-b border-dashed border-[#a7a7a7] px-[30px] pt-6 pb-[15px]">
                <p
                  v-if="paymentDetails.merchant_name"
                  class="mt-0 mr-0 mb-1 ml-0 font-sans text-[13px] leading-[1.4] font-normal text-[#314865] [overflow-wrap:anywhere]"
                >
                  {{ paymentDetails.merchant_name }}
                </p>
                <div>
                  <strong class="text-[21px] font-bold text-[#172c49] tabular-nums">{{
                    Number(paymentDetails.amount).toFixed(2)
                  }}</strong
                  ><span class="ml-[10px] text-[10px] text-[#314865]">{{
                    paymentDetails.currency
                  }}</span>
                </div>
              </div>
              <div class="relative mx-auto my-[12px] aspect-square w-56 max-w-[calc(100%-24px)]">
                <img
                  class="block h-full w-full"
                  :src="paymentQrImage"
                  alt="Scan to pay with KHQR"
                  width="224"
                  height="224"
                />
                <img
                  class="absolute top-1/2 left-1/2 h-[14.3%] w-[14.3%] -translate-x-1/2 -translate-y-1/2"
                  src="/aba-bakong.svg"
                  alt=""
                  aria-hidden="true"
                  width="32"
                  height="32"
                />
              </div>
            </div>
            <p
              v-if="paymentDetails && !paymentExpired && !qrTimeUp"
              class="m-0 font-sans text-base leading-[1.5] font-normal text-[#737373]"
            >
              {{ t('checkout.scanWithApp') }}
            </p>
            <div
              v-if="!paymentDetails && !errorMessage"
              class="flex justify-center py-6"
              role="status"
              :aria-label="t('checkout.preparingQr')"
            >
              <Skeleton class="size-60" />
            </div>
            <p
              v-if="paymentDetails && !paymentExpired"
              class="mt-4 font-sans text-[12px] leading-[1.5] font-normal text-[#677281]"
              role="status"
              aria-atomic="true"
            >
              {{ paymentStatusMessage }}
            </p>
            <CheckoutFeedback
              v-if="paymentWarning || errorMessage"
              class="mt-5"
              :title="
                errorMessage
                  ? t('checkout.paymentUnavailable')
                  : paymentExpired
                    ? t('checkout.qrExpired')
                    : t('checkout.paymentNotReceived')
              "
              :description="errorMessage || paymentWarning"
              :action="
                paymentDetails && !paymentExpired
                  ? t('checkout.checkPaymentAgain')
                  : t('checkout.backToCheckout')
              "
              :busy="isVerifying"
              @retry="paymentDetails && !paymentExpired ? checkPayment() : closePaymentModal()"
            />
            <div class="mx-auto mt-5 grid w-full max-w-[280px] gap-3">
              <a
                v-if="canOpenAbaApp"
                :href="paymentDetails.deeplink_url"
                class="block w-full cursor-pointer border border-solid border-transparent bg-accent p-4 text-center rounded-xl text-sm font-semibold text-white no-underline hover:bg-accent-hover"
              >
                {{ t('checkout.openAba') }}
              </a>
              <button
                class="block w-full cursor-pointer border border-solid border-line bg-transparent p-4 text-center rounded-xl text-sm font-semibold text-ink no-underline hover:bg-ink hover:text-white disabled:cursor-not-allowed"
                type="button"
                @click="closePaymentModal"
              >
                {{ t('checkout.close') }}
              </button>
            </div>
          </div>
        </Transition>
      </DialogContent>
    </Dialog>

    <div
      v-if="sessionState === 'checking'"
      role="status"
      aria-busy="true"
      :aria-label="t('session.checking')"
      class="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12"
    >
      <div class="min-w-0" aria-hidden="true">
        <div class="grid gap-7 rounded-2xl bg-paper p-5 sm:p-7">
          <div class="grid gap-5">
            <Skeleton class="h-8 w-48 max-w-full" />
            <Skeleton class="h-20 w-full" />
            <div class="grid gap-4 sm:grid-cols-2">
              <Skeleton v-for="field in 4" :key="field" class="h-14 w-full" />
            </div>
          </div>
          <Separator />
          <div v-for="section in 2" :key="section" class="grid gap-5">
            <Skeleton class="h-8 w-44 max-w-full" />
            <Skeleton class="h-20 w-full" />
          </div>
        </div>
      </div>
      <div class="grid min-w-0 gap-5 rounded-2xl bg-paper p-5 sm:p-7" aria-hidden="true">
        <Skeleton class="h-7 w-40 max-w-full" />
        <div v-for="item in 2" :key="item" class="grid grid-cols-[4rem_minmax(0,1fr)] gap-3">
          <Skeleton class="size-16 rounded-lg" />
          <div class="grid gap-2">
            <Skeleton class="h-5 w-3/4" />
            <Skeleton class="h-4 w-1/2" />
            <Skeleton class="h-7 w-24" />
          </div>
        </div>
        <Separator />
        <Skeleton class="h-5 w-full" />
        <Skeleton class="h-5 w-full" />
        <Skeleton class="h-8 w-full" />
        <Skeleton class="h-12 w-full rounded-full" />
      </div>
    </div>
    <CheckoutFeedback
      v-else-if="sessionState === 'unavailable'"
      :title="t('session.unavailable')"
      :description="t('session.retryHelp')"
      :action="t('checkout.retryAddresses')"
      @retry="retrySession"
    />
    <form
      v-else-if="sessionState === 'ready'"
      :inert="isSubmitted"
      class="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12"
      novalidate
      :aria-busy="isSubmitting"
      @submit.prevent="submitOrder"
    >
      <div class="min-w-0">
        <div class="grid gap-5">
          <section :class="checkoutCardClass" aria-labelledby="delivery-address-title">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span
                  class="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-muted"
                  aria-hidden="true"
                  ><StoreIcon name="pin" class="size-4 text-accent"
                /></span>
                <h2 id="delivery-address-title" :class="sectionLabelClass">
                  {{ t('checkout.deliveryAddress') }}
                </h2>
              </div>
              <Button
                v-if="addresses.length && !isLoadingAddresses"
                id="change-delivery-address"
                variant="ghost"
                type="button"
                size="sm"
                :disabled="isSubmitting || isDeletingAddress"
                @click="openAddressPicker"
                >{{ t('checkout.changeAddress')
                }}<svg
                  data-icon="inline-end"
                  class="fill-none stroke-current stroke-[1.5]"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="m9 5 7 7-7 7" /></svg
              ></Button>
            </div>
            <div
              v-if="isLoadingAddresses"
              class="grid gap-3"
              role="status"
              :aria-label="t('checkout.loadingAddresses')"
            >
              <Skeleton class="h-6 w-1/3" /><Skeleton class="h-16 w-full" />
            </div>
            <CheckoutFeedback
              v-else-if="addressesError"
              :title="t('checkout.addressLoadTitle')"
              :description="addressesError"
              :action="t('checkout.retryAddresses')"
              @retry="loadAddresses"
            />
            <div v-if="selectedAddress && !isLoadingAddresses" class="grid gap-5">
              <div class="flex items-start gap-4">
                <span
                  class="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft"
                  ><svg
                    class="size-5 fill-none stroke-ink stroke-[1.5]"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z" />
                    <circle cx="12" cy="10" r="2.2" /></svg
                ></span>
                <div class="grid min-w-0 gap-1 wrap-anywhere">
                  <strong class="text-base font-semibold">{{ selectedAddress.name }}</strong
                  ><span class="text-sm text-muted">{{ selectedAddress.phone }}</span>
                  <p class="mt-2 mb-0 text-base leading-relaxed">
                    {{ selectedAddress.address }}, {{ selectedAddress.city }}
                  </p>
                  <p v-if="selectedAddress.note" class="m-0 text-sm text-muted">
                    {{ selectedAddress.note }}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                type="button"
                class="w-fit rounded-full"
                :disabled="isSubmitting || isDeletingAddress"
                @click="useNewAddress"
                ><svg
                  data-icon="inline-start"
                  class="fill-none stroke-current stroke-[1.5]"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" /></svg
                >{{ t('checkout.addAddress') }}</Button
              >
            </div>
            <FieldSet
              v-show="selectedAddressId === 'new'"
              :disabled="selectedAddressId !== 'new' || isLoadingAddresses || isSubmitting"
            >
              <FieldLegend class="sr-only">{{ t('checkout.newAddress') }}</FieldLegend>
              <FieldGroup class="sm:grid-cols-2">
                <Field :data-invalid="Boolean(fieldErrors.city)" class="sm:col-span-2">
                  <FieldLabel for="checkout-city">{{ t('checkout.cityProvince') }} </FieldLabel>
                  <PopoverRoot
                    v-model:open="provinceOpen"
                    @update:open="!$event && (provinceQuery = '')"
                  >
                    <PopoverTrigger as-child>
                      <button
                        id="checkout-city"
                        type="button"
                        :disabled="selectedAddressId !== 'new' || isLoadingAddresses || isSubmitting"
                        :aria-invalid="Boolean(fieldErrors.city)"
                        :aria-describedby="fieldErrors.city ? 'checkout-city-error' : undefined"
                        class="scroll-mt-28 flex min-h-12 w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-4 py-3 text-left text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
                        :class="[
                          fieldErrors.city
                            ? 'border-danger-line bg-danger-soft'
                            : 'border-line bg-accent-soft/70 hover:border-ink/40 hover:bg-accent-soft',
                          form.city ? 'font-medium text-ink' : 'text-muted/75',
                        ]"
                      >
                        <span class="truncate">{{
                          form.city || t('checkout.selectProvince')
                        }}</span>
                        <StoreIcon name="down" class="size-4 shrink-0 text-muted" />
                      </button>
                    </PopoverTrigger>
                    <PopoverPortal>
                      <PopoverContent
                        align="start"
                        :side-offset="6"
                        :collision-padding="12"
                        class="z-[60] w-[var(--reka-popover-trigger-width)] overflow-hidden rounded-2xl border border-line bg-paper text-ink shadow-[0_12px_32px_rgb(0_0_0/12%)] focus:outline-none"
                      >
                        <div class="flex items-center gap-2 border-b border-line px-3 py-2">
                          <StoreIcon name="search" class="size-4 shrink-0 text-muted" />
                          <input
                            v-model="provinceQuery"
                            type="search"
                            :placeholder="`${t('products.search')}...`"
                            :aria-label="t('checkout.selectProvince')"
                            class="w-full min-w-0 bg-transparent py-1 text-sm text-ink placeholder:text-muted/75 outline-none"
                            @keydown.enter.prevent="
                              filteredProvinces.length && selectProvince(filteredProvinces[0])
                            "
                          />
                        </div>
                        <div class="max-h-60 overflow-y-auto p-1.5" role="listbox">
                          <button
                            v-for="province in filteredProvinces"
                            :key="province"
                            type="button"
                            role="option"
                            :aria-selected="form.city === province"
                            class="flex min-h-10 w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-sm font-medium transition-colors hover:bg-accent-soft hover:text-ink"
                            :class="
                              form.city === province
                                ? 'bg-accent-soft font-semibold text-ink'
                                : 'text-muted'
                            "
                            @click="selectProvince(province)"
                          >
                            <span class="truncate">{{ province }}</span>
                            <StoreIcon
                              v-if="form.city === province"
                              name="check"
                              class="size-4 shrink-0 text-ink"
                            />
                          </button>
                          <p
                            v-if="!filteredProvinces.length"
                            class="m-0 px-3 py-4 text-center text-xs text-muted"
                          >
                            {{ t('products.noMatch') }}
                          </p>
                        </div>
                      </PopoverContent>
                    </PopoverPortal>
                  </PopoverRoot>
                  <FieldError v-if="fieldErrors.city" id="checkout-city-error">{{
                    fieldErrors.city
                  }}</FieldError>
                </Field>
                <Field :data-invalid="Boolean(fieldErrors.address)" class="sm:col-span-2">
                  <FieldLabel for="checkout-address">{{ t('checkout.address') }} </FieldLabel>
                  <Textarea
                    id="checkout-address"
                    v-model="form.address"
                    autocomplete="street-address"
                    :aria-invalid="Boolean(fieldErrors.address)"
                    :aria-describedby="fieldErrors.address ? 'checkout-address-error' : undefined"
                    @input="clearFieldError('address')"
                    required
                    maxlength="255"
                    rows="2"
                    :placeholder="t('checkout.addressPlaceholder')"
                  />
                  <FieldError v-if="fieldErrors.address" id="checkout-address-error">{{
                    fieldErrors.address
                  }}</FieldError>
                </Field>
                <Field :data-invalid="Boolean(fieldErrors.note)" class="sm:col-span-2">
                  <FieldLabel for="checkout-note"
                    >{{ t('checkout.deliveryNote') }}
                    <span class="font-normal text-muted"
                      >({{ t('checkout.optional') }})</span
                    ></FieldLabel
                  >
                  <Textarea
                    id="checkout-note"
                    v-model="form.note"
                    autocomplete="off"
                    :aria-invalid="Boolean(fieldErrors.note)"
                    :aria-describedby="fieldErrors.note ? 'checkout-note-error' : undefined"
                    @input="clearFieldError('note')"
                    maxlength="1000"
                    rows="2"
                    :placeholder="t('checkout.notePlaceholder')"
                  />
                  <FieldError v-if="fieldErrors.note" id="checkout-note-error">{{
                    fieldErrors.note
                  }}</FieldError>
                </Field>
              </FieldGroup>
            </FieldSet>
          </section>
          <section
            v-if="selectedAddressId === 'new'"
            :class="checkoutCardClass"
            aria-labelledby="contact-information-title"
          >
              <div class="flex items-center gap-3">
                <span
                  class="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-muted"
                  aria-hidden="true"
                  ><StoreIcon name="phone" class="size-4 text-accent"
                /></span>
                <h2 id="contact-information-title" :class="sectionLabelClass">
                  {{ t('checkout.contactInformation') }}
                </h2>
              </div>
              <Field :data-invalid="Boolean(fieldErrors.phone)">
                <FieldLabel for="checkout-phone">{{ t('checkout.phone') }} </FieldLabel>
                <span id="checkout-phone-hint" class="sr-only">{{
                  t('checkout.phoneTitle')
                }}</span>
                <InputGroup>
                  <InputGroupAddon
                    class="flex items-center gap-1.5 pr-1 text-sm font-semibold text-ink"
                  >
                    <CountryFlag country="kh" class="h-4 w-auto shrink-0 rounded-[2px]" />
                    <span>+855</span>
                    <span class="ml-1 h-5 w-px bg-line" aria-hidden="true" />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="checkout-phone"
                    v-model="form.phone"
                    autocomplete="tel"
                    :disabled="isLoadingAddresses || isSubmitting"
                    :aria-invalid="Boolean(fieldErrors.phone)"
                    :aria-describedby="
                      fieldErrors.phone
                        ? 'checkout-phone-hint checkout-phone-error'
                        : 'checkout-phone-hint'
                    "
                    @input="clearFieldError('phone')"
                    required
                    type="tel"
                    inputmode="tel"
                    maxlength="30"
                    :placeholder="t('checkout.phoneExample')"
                  />
                </InputGroup>
                <FieldError v-if="fieldErrors.phone" id="checkout-phone-error">{{
                  fieldErrors.phone
                }}</FieldError>
              </Field>
          </section>
          <section :class="checkoutCardClass">
            <div class="flex items-center gap-3">
              <span
                class="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-muted"
                aria-hidden="true"
                ><StoreIcon name="truck" class="size-4 text-accent"
              /></span>
              <h2 :class="sectionLabelClass">{{ t('checkout.selectDelivery') }}</h2>
            </div>
            <div
              v-if="isLoadingLogistics"
              class="grid gap-3"
              role="status"
              :aria-label="t('checkout.loadingDelivery')"
            >
              <Skeleton class="h-20 w-full" /><Skeleton class="h-20 w-full" />
            </div>
            <CheckoutFeedback
              v-else-if="logisticsError"
              :title="t('checkout.deliveryLoadTitle')"
              :description="logisticsError"
              :action="t('checkout.retryAddresses')"
              @retry="loadLogistics"
            />
            <label v-for="logistic in logistics" v-else :key="logistic.id" :class="optionClass">
              <input
                v-model="selectedLogisticId"
                type="radio"
                name="delivery"
                :value="logistic.id"
                required
                class="m-0 accent-accent"
              />
              <span class="flex size-11 items-center justify-center"
                ><img
                  v-if="logistic.image && !failedImages.has(`logistic-${logistic.id}`)"
                  @error="failedImages.add(`logistic-${logistic.id}`)"
                  :class="optionImageClass"
                  :src="assetUrl(logistic.image)"
                  alt=""
                  loading="lazy" /><svg
                  v-else
                  class="size-6 fill-none stroke-muted stroke-[1.5]"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M3 6h11v11H3zM14 10h4l3 4v3h-7" />
                  <circle cx="7" cy="18" r="2" />
                  <circle cx="18" cy="18" r="2" /></svg
              ></span>
              <span class="grid gap-[0.3rem]">
                <strong class="text-base font-semibold text-ink">{{ logistic.name }}</strong>
                <small
                  v-if="logistic.description && logistic.description !== 'null'"
                  class="text-sm leading-relaxed text-muted"
                  >{{ logistic.description }}</small
                >
              </span>
              <b class="text-sm font-semibold text-sale">{{ formatPrice(logistic.price) }}</b>
            </label>
            <Empty v-if="!isLoadingLogistics && !logisticsError && !logistics.length">
              <EmptyTitle>{{ t('checkout.noDeliveryTitle') }}</EmptyTitle>
              <EmptyDescription>{{ t('checkout.noDelivery') }}</EmptyDescription>
              <Button type="button" variant="outline" size="sm" @click="loadLogistics">{{
                t('checkout.retryAddresses')
              }}</Button>
            </Empty>
          </section>

          <section :class="checkoutCardClass">
            <div class="flex items-center gap-3">
              <span
                class="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-muted"
                aria-hidden="true"
                ><StoreIcon name="card" class="size-4 text-accent"
              /></span>
              <h2 :class="sectionLabelClass">{{ t('checkout.paymentMethod') }}</h2>
            </div>
            <label :class="optionClass">
              <input
                checked
                type="radio"
                name="payment"
                value="aba-khqr"
                class="m-0 accent-accent"
              />
              <img :class="optionImageClass" :src="abaKhqrLogo" alt="ABA KHQR logo" />
              <span class="grid gap-[0.3rem]">
                <strong class="text-base font-semibold text-ink">ABA KHQR</strong>
                <small class="text-sm leading-relaxed text-muted">{{
                  t('checkout.paySecurely')
                }}</small>
              </span>
            </label>
          </section>
        </div>
      </div>
      <aside :class="[checkoutCardClass, 'lg:sticky lg:top-40 xl:top-28']">
        <div class="flex items-center gap-3">
          <span
            class="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-muted"
            aria-hidden="true"
            ><StoreIcon name="bag" class="size-4 text-accent"
          /></span>
          <h2 :class="sectionLabelClass">
            {{ t('checkout.orderSummary') }}
          </h2>
        </div>
        <CheckoutFeedback
          v-if="cartError"
          :title="t('checkout.cartLoadTitle')"
          :description="cartError"
          :action="t('checkout.retryAddresses')"
          :busy="isRefreshingCart"
          @retry="refreshCheckoutCart"
        />
        <CheckoutFeedback
          v-if="productsError"
          :title="t('checkout.productsLoadTitle')"
          :description="productsError"
          :action="t('checkout.retryAddresses')"
          :busy="isLoadingProducts"
          @retry="loadProducts"
        />
        <CheckoutFeedback
          v-if="unavailableItems.length"
          :title="t('checkout.checkoutPaused')"
          :description="t('checkout.fixCart')"
        />
        <div class="grid gap-5" :aria-busy="isRefreshingCart || isLoadingProducts">
          <CartRowsSkeleton
            v-if="isRefreshingCart || isLoadingProducts"
            :count="cart.length || 2"
          />
          <template v-else>
            <Empty v-if="!cart.length"
              ><EmptyTitle>{{ t('checkout.cartEmpty') }}</EmptyTitle
              ><EmptyDescription>{{ t('checkout.cartEmptyHelp') }}</EmptyDescription
              ><Button as-child variant="outline"
                ><RouterLink to="/products">{{
                  t('checkout.continueShopping')
                }}</RouterLink></Button
              ></Empty
            >
            <article
              v-for="item in cart"
              :key="item.variantId"
              :class="[
                'grid min-w-0 grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-3 pt-1',
                item.unavailable ? 'bg-[#fff9f7] px-3 pb-3' : '',
              ]"
            >
              <div
                class="flex size-20 items-center justify-center overflow-hidden rounded-2xl bg-accent-soft"
              >
                <img
                  v-if="imageUrl(item) && !failedImages.has(`item-${item.variantId}`)"
                  @error="failedImages.add(`item-${item.variantId}`)"
                  class="h-full w-full object-contain"
                  :src="imageUrl(item)"
                  :alt="item.productName"
                />
                <span v-else class="px-2 text-center text-xs text-muted" aria-hidden="true">{{
                  t('checkout.noImage')
                }}</span>
              </div>
              <div class="grid min-w-0 gap-[0.25rem]">
                <div class="flex flex-wrap items-center gap-2">
                  <strong
                    class="text-base leading-snug font-semibold text-ink [overflow-wrap:anywhere]"
                    >{{ item.productName }}</strong
                  >
                  <span
                    v-if="item.unavailable"
                    class="bg-danger px-2 py-1 text-[0.52rem] font-bold text-white uppercase"
                    >{{ t('checkout.unavailable') }}</span
                  >
                </div>
                <small
                  v-if="item.unavailable"
                  class="text-[0.68rem] leading-[1.4] text-[#7e271c]"
                  role="alert"
                >
                  {{ t('checkout.productUnavailable') }}
                </small>
                <DropdownMenu v-if="!item.unavailable">
                  <DropdownMenuTrigger as-child>
                    <button
                      type="button"
                      :aria-label="`${t('checkout.productOption')}: ${item.productName}`"
                      class="mt-1 inline-flex w-fit max-w-full cursor-pointer items-center justify-between gap-2.5 rounded-full border border-line bg-accent-soft/70 px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink/40 hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <span class="truncate">{{ selectedVariantLabel(item) }}</span>
                      <StoreIcon name="down" class="size-3.5 shrink-0 text-muted" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    :side-offset="6"
                    class="z-[60] w-56 rounded-2xl p-1.5"
                  >
                    <DropdownMenuItem
                      v-for="variant in variantsFor(item)"
                      :key="variant.id"
                      :disabled="!variant.is_active || Number(variant.stock_qty) <= 0"
                      class="min-h-9 justify-between rounded-xl px-3 text-xs font-medium"
                      :class="
                        String(variant.id) === String(item.variantId)
                          ? 'bg-accent-soft font-semibold text-ink'
                          : 'text-muted hover:text-ink'
                      "
                      @select="
                        String(variant.id) !== String(item.variantId) &&
                        changeVariant(item, String(variant.id))
                      "
                    >
                      <span class="truncate"
                        >{{ optionLabel(productFor(item), variant.name)
                        }}{{
                          Number(variant.stock_qty) <= 0 ? ` (${t('cart.outOfStock')})` : ''
                        }}</span
                      >
                      <StoreIcon
                        v-if="String(variant.id) === String(item.variantId)"
                        name="check"
                        class="size-3.5 shrink-0 text-ink"
                      />
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div class="col-start-2 grid gap-1">
                <div class="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    class="size-9 rounded-full border-line"
                    :aria-label="t('cart.decreaseQuantity')"
                    :disabled="item.unavailable || item.quantity <= 1"
                    @click="changeQuantity(item, item.quantity - 1)"
                  >
                    <StoreIcon name="minus" class="size-4" />
                  </Button>
                  <span
                    class="min-w-6 text-center text-sm font-semibold text-ink tabular-nums"
                    aria-live="polite"
                    >{{ item.quantity }}</span
                  >
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    class="size-9 rounded-full border-line"
                    :aria-label="t('cart.increaseQuantity')"
                    :disabled="
                      item.unavailable ||
                      item.quantity >= Number(variantFor(item)?.stock_qty ?? Infinity)
                    "
                    @click="changeQuantity(item, item.quantity + 1)"
                  >
                    <StoreIcon name="plus" class="size-4" />
                  </Button>
                </div>
              </div>
              <div class="col-start-3 row-start-1 self-start justify-self-end">
                <PopoverRoot
                  :open="itemToRemoveId === item.variantId"
                  @update:open="itemToRemoveId = $event ? item.variantId : null"
                >
                  <PopoverTrigger as-child>
                    <Button
                      type="button"
                      size="icon"
                      class="size-9 shrink-0 rounded-full bg-sale text-white hover:bg-red-700 focus-visible:ring-sale"
                      :aria-label="`${t('cart.removeFromBag')}: ${item.productName}`"
                      :disabled="isSubmitting || isRefreshingCart"
                    >
                      <StoreIcon name="trash" class="size-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverPortal>
                    <PopoverContent
                      side="bottom"
                      align="end"
                      :side-offset="8"
                      :collision-padding="12"
                      class="z-[60] w-64 rounded-2xl border border-line bg-paper p-3.5 text-left text-ink shadow-[0_14px_36px_rgba(17,17,17,0.16)] focus:outline-none"
                    >
                      <p class="m-0 text-sm font-semibold text-ink">
                        {{ t('cart.removeTitle') }}
                      </p>
                      <p class="mt-1 mb-3 text-xs leading-relaxed text-muted">
                        {{ t('cart.removeDescription') }}
                      </p>
                      <div class="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          class="min-h-8 rounded-full px-3 text-xs"
                          @click="itemToRemoveId = null"
                          >{{ t('cart.cancel') }}</Button
                        >
                        <Button
                          type="button"
                          size="sm"
                          class="min-h-8 rounded-full bg-sale px-3 text-xs text-white hover:bg-red-700"
                          @click="removeCartItem(item)"
                          >{{ t('cart.remove') }}</Button
                        >
                      </div>
                    </PopoverContent>
                  </PopoverPortal>
                </PopoverRoot>
              </div>
              <div
                class="col-start-3 row-start-2 grid justify-items-end gap-0.5 text-right whitespace-nowrap"
              >
                <b
                  :class="[
                    'text-base font-bold tabular-nums',
                    item.unavailable ? 'text-muted line-through' : 'text-sale',
                  ]"
                  >{{ formatPrice(lineTotal(item)) }}</b
                >
                <span
                  v-if="item.originalPrice"
                  class="text-[0.72rem] text-muted line-through tabular-nums"
                  >{{ formatPrice(item.originalPrice * item.quantity) }}</span
                >
              </div>
            </article>
          </template>
        </div>
        <Separator />
        <div :class="summaryRowClass">
          <span :class="summaryLabelClass">{{ t('checkout.subtotal') }}</span
          ><Skeleton v-if="isRefreshingCart" class="h-6 w-16" /><strong
            v-else
            :class="summaryValueClass"
            >{{ formatPrice(subtotal) }}</strong
          >
        </div>
        <p v-if="unavailableItems.length" class="m-0 text-sm leading-relaxed text-muted">
          {{ t('cart.unavailableExcluded') }}
        </p>
        <div :class="summaryRowClass">
          <span :class="summaryLabelClass">{{ t('checkout.delivery') }}</span
          ><Skeleton v-if="isLoadingLogistics" class="h-6 w-16" /><strong
            v-else
            :class="summaryValueClass"
            >{{ formatPrice(deliveryFee) }}</strong
          >
        </div>
        <div :class="[summaryRowClass, 'mt-1 pt-2']">
          <span :class="summaryLabelClass">{{ t('checkout.total') }}</span
          ><Skeleton v-if="isRefreshingCart || isLoadingLogistics" class="h-8 w-24" /><strong
            v-else
            class="text-2xl font-semibold text-sale"
            >{{ formatPrice(total) }}</strong
          >
        </div>
        <CheckoutFeedback
          v-if="errorMessage && !isSubmitted"
          :title="t('checkout.orderErrorTitle')"
          :description="errorMessage"
        />
        <Button
          id="checkout-payment-button"
          size="lg"
          class="group mt-1 h-auto min-h-14 w-full justify-between rounded-full py-2 pr-2 pl-6 whitespace-normal text-left"
          type="submit"
          :disabled="
            !cart.length ||
            !canCheckout ||
            isSubmitting ||
            isPreparingOrder ||
            isLoadingLogistics ||
            isLoadingAddresses ||
            isDeletingAddress ||
            isRefreshingCart ||
            !selectedLogistic
          "
        >
          {{
            isSubmitting
              ? t('checkout.creatingOrder')
              : canCheckout
                ? t('checkout.continuePayment')
                : t('checkout.fixCartFirst')
          }}
          <span
            class="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15"
            aria-hidden="true"
            ><svg
              data-icon="inline-end"
              class="fill-none stroke-current stroke-[1.5] transition-transform duration-200 ease-[cubic-bezier(0.2,0.7,0.2,1)] group-hover:translate-x-0.5"
              viewBox="0 0 24 24"
            >
              <path d="M5 12h14m-6-6 6 6-6 6" /></svg
          ></span>
        </Button>
      </aside>
    </form>
    <Dialog v-model:open="addressPickerOpen">
      <DialogContent @close-auto-focus="restorePickerFocus">
        <div class="flex items-start justify-between gap-4">
          <div class="grid gap-2">
            <DialogTitle class="m-0 text-2xl font-semibold tracking-tight">{{
              t('checkout.chooseAddress')
            }}</DialogTitle
            ><DialogDescription class="m-0 text-sm leading-relaxed text-muted">{{
              t('checkout.chooseAddressHelp')
            }}</DialogDescription>
          </div>
          <DialogClose as-child
            ><Button
              variant="ghost"
              size="icon"
              type="button"
              class="size-11 shrink-0 rounded-full"
              :aria-label="t('checkout.close')"
              ><svg
                class="fill-none stroke-current stroke-[1.5]"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="m6 6 12 12M6 18 18 6" /></svg></Button
          ></DialogClose>
        </div>
        <FieldSet>
          <FieldLegend class="sr-only">{{ t('checkout.chooseAddress') }}</FieldLegend>
          <RadioGroup
            v-model="pendingAddressId"
            :disabled="isDeletingAddress"
            :aria-label="t('checkout.chooseAddress')"
            class="gap-3"
          >
            <div
              v-for="address in addresses"
              :key="address.id"
              class="flex min-w-0 items-start gap-2 rounded-2xl bg-accent-soft/70 p-4 ring-1 ring-transparent transition-[background-color,box-shadow] duration-200 ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none has-[[data-state=checked]]:bg-paper has-[[data-state=checked]]:ring-ink/70"
            >
              <label
                :for="`saved-address-${address.id}`"
                class="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
                ><RadioGroupItem
                  :id="`saved-address-${address.id}`"
                  :value="String(address.id)"
                  class="mt-1 size-5"
                /><span class="grid min-w-0 gap-1 wrap-anywhere"
                  ><strong class="text-base font-semibold">{{ address.name }}</strong
                  ><span class="text-sm text-muted">{{ address.phone }}</span
                  ><span class="mt-1 text-sm leading-relaxed"
                    >{{ address.address }}, {{ address.city }}</span
                  ></span
                ></label
              >
              <Button
                :id="`delete-address-${address.id}`"
                type="button"
                variant="ghost"
                size="icon"
                class="size-11 shrink-0 rounded-full"
                :aria-label="`${t('checkout.deleteAddress')}: ${address.name}`"
                :disabled="isDeletingAddress"
                @click="requestDeleteAddress(address)"
                ><svg
                  class="fill-none stroke-current stroke-[1.5]"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6m4-6v6" /></svg
              ></Button>
            </div>
            <label
              for="new-delivery-address"
              class="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl bg-accent-soft/70 p-4 ring-1 ring-transparent has-[[data-state=checked]]:bg-paper has-[[data-state=checked]]:ring-ink/70"
              ><RadioGroupItem id="new-delivery-address" value="new" class="size-5" /><span
                class="text-sm font-semibold"
                >{{ t('checkout.newAddress') }}</span
              ><svg
                class="ml-auto size-5 fill-none stroke-muted stroke-[1.5]"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" /></svg
            ></label>
          </RadioGroup>
        </FieldSet>
        <Button
          type="button"
          size="lg"
          class="rounded-full"
          :disabled="isDeletingAddress"
          @click="applyAddressSelection"
          >{{
            pendingAddressId === 'new' ? t('checkout.addAddress') : t('checkout.useAddress')
          }}</Button
        >
      </DialogContent>
    </Dialog>
    <AlertDialog :open="Boolean(addressToDelete)" @update:open="closeDeleteDialog">
      <AlertDialogContent
        @escape-key-down="isDeletingAddress && $event.preventDefault()"
        @close-auto-focus="restoreAddressFocus"
      >
        <AlertDialogTitle class="text-lg font-semibold">{{
          t('checkout.deleteAddressTitle')
        }}</AlertDialogTitle>
        <AlertDialogDescription class="text-sm leading-relaxed text-muted">{{
          t('checkout.deleteAddressDescription')
        }}</AlertDialogDescription>
        <p
          class="m-0 rounded-lg border border-line bg-accent-soft p-3 text-sm text-ink wrap-anywhere"
        >
          {{ addressToDelete?.address }}, {{ addressToDelete?.city }}
        </p>
        <CheckoutFeedback
          v-if="deleteAddressError"
          :title="t('checkout.deleteAddressErrorTitle')"
          :description="deleteAddressError"
        />
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel as-child
            ><Button
              type="button"
              variant="outline"
              class="rounded-full"
              :disabled="isDeletingAddress"
              >{{ t('checkout.cancel') }}</Button
            ></AlertDialogCancel
          >
          <Button
            type="button"
            variant="destructive"
            class="rounded-full"
            :disabled="isDeletingAddress"
            @click="confirmDeleteAddress"
            >{{
              isDeletingAddress ? t('checkout.deletingAddress') : t('checkout.deleteAddress')
            }}</Button
          >
        </div>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
