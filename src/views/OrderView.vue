<script setup>
import OrderReviewForm from '../components/product/OrderReviewForm.vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { StepperRoot, StepperItem, StepperIndicator, StepperTitle, StepperSeparator } from 'reka-ui'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs.js'
import { Button } from '../components/ui/button.js'
import { Badge } from '../components/ui/badge.js'
import { Separator } from '../components/ui/field.js'
import { Alert, AlertTitle, Empty, EmptyTitle, Skeleton } from '../components/ui/feedback.js'
import { clearSession, isAuthenticated } from '../services/authService'
import {
  canResumeOrderPayment,
  effectivePaymentStatus,
  getGuestOrders,
  getGuestOrderToken,
  getOrders,
  updateGuestOrder,
  verifyOrderPayment,
} from '../services/orderService'
import { formatPrice } from '../utils/pricing'
import { locale, t } from '../services/i18n'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../components/ui/dialog.js'

const reviewItem = ref(null)
const reviewedProducts = ref(new Set())
const finishReview = (productId) => {
  reviewedProducts.value.add(productId)
  if (reviewItem.value?.product_id === productId) reviewItem.value = null
}

const isLoggedIn = ref(isAuthenticated())
const orders = ref([])
const isLoading = ref(true)
const errorMessage = ref('')
const requestInFlight = ref(false)
const now = ref(Date.now())
let expiryTicker
let pageUnmounted = false
const router = useRouter()
const deliveryFilter = ref('all')

const icons = {
  clock: 'M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  box: 'm4 7.5 8-4.5 8 4.5v9L12 21l-8-4.5ZM4 7.5l8 4.5 8-4.5M12 12v9M8 5.25l8 4.5',
  truck:
    'M3 6h11v11H3ZM14 10h3.5L21 13.5V17h-7M9 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM19 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  check: 'm5 12 4 4L19 6',
  chevron: 'm6 9 6 6 6-6',
  bag: 'M5 7h14l1 14H4ZM9 8V6a3 3 0 0 1 6 0v2',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  calendar: 'M8 3v4M16 3v4M4 10h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z',
  refresh: 'M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1',
  alert: 'M12 9v4m0 4h.01M10.3 3.9 1.8 18.2A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z',
}
const iconClass = 'size-5 shrink-0 fill-none stroke-current stroke-[1.5]'
const shippingSteps = [
  { value: 'pending', icon: 'clock' },
  { value: 'processing', icon: 'box' },
  { value: 'shipped', icon: 'truck' },
]
const shippingStep = (status) =>
  shippingSteps.findIndex((step) => step.value === statusValue(status)) + 1

const filterOptions = computed(() => [
  { value: 'all', label: t('products.all') },
  { value: 'pending', label: t('orders.status.pending') },
  { value: 'progress', label: t('orders.inProgress') },
  { value: 'shipped', label: t('orders.shipped') },
  { value: 'expired', label: t('orders.expired') },
])

const withValues = (key, values) =>
  Object.entries(values).reduce(
    (message, [name, value]) => message.replace(`{${name}}`, value),
    t(key),
  )
const itemCount = (count) =>
  withValues(count === 1 ? 'orders.itemCount' : 'orders.itemsCount', { count })
const orderCount = (count) =>
  withValues(count === 1 ? 'orders.orderCount' : 'orders.ordersCount', { count })

const displayTimeZone = import.meta.env.VITE_TIME_ZONE || 'Asia/Phnom_Penh'

const formatDate = (date) => {
  const timestamp = date ? Date.parse(date) : NaN
  return Number.isNaN(timestamp)
    ? '—'
    : new Intl.DateTimeFormat(locale.value === 'km' ? 'km-KH' : 'en-US', {
        dateStyle: 'medium',
        timeZone: displayTimeZone,
      }).format(new Date(timestamp))
}

const dateKey = (date) => {
  const timestamp = date ? Date.parse(date) : NaN
  return Number.isNaN(timestamp)
    ? 'unknown'
    : new Intl.DateTimeFormat('en-CA', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        timeZone: displayTimeZone,
      }).format(new Date(timestamp))
}

const statusValue = (status) =>
  String((typeof status === 'object' ? status?.value || status?.name : status) || '')
    .trim()
    .toLowerCase()

const paymentStatus = (order) => effectivePaymentStatus(order, now.value)

const statusLabel = (status) => {
  const value = statusValue(status)
  return value && t(`orders.status.${value}`) !== `orders.status.${value}`
    ? t(`orders.status.${value}`)
    : t('orders.unknown')
}

const statusVariant = (status) => {
  const value = statusValue(status)
  if (value === 'paid' || value === 'shipped') return 'success'
  if (value === 'expired' || value === 'partial' || value === 'cancelled') return 'destructive'
  if (value === 'processing' || value === 'pending') return 'warning'
  return 'outline'
}

const hasPaymentStatus = (order) =>
  order && Object.prototype.hasOwnProperty.call(order, 'payment_status')

const remainingPaymentSeconds = (order) => {
  if (paymentStatus(order) !== 'pending') return null
  const rawExpiry = order?.payment_expires_at || order?.expires_at
  if (!rawExpiry) return null
  const deadline = Date.parse(rawExpiry)
  if (!Number.isFinite(deadline)) return null
  return Math.max(0, Math.ceil((deadline - now.value) / 1000))
}

const formatCountdown = (seconds) => {
  const totalSeconds = Math.max(0, Number(seconds) || 0)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(secs).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

const canPayOrder = (order) => canResumeOrderPayment(order, now.value)

const openPayment = (order) => {
  if (!canPayOrder(order)) return
  router.push({
    name: 'checkout-payment',
    params: { orderId: order.id },
    state: {
      orderNumber: order.order_number || `#${order.id}`,
      amount: Number(order.total_amount || 0),
      from: '/orders',
    },
  })
}

const hasActivePendingExpiry = computed(() =>
  orders.value.some((order) => {
    const remaining = remainingPaymentSeconds(order)
    return remaining !== null && remaining > 0
  }),
)

const stopExpiryTicker = () => {
  clearInterval(expiryTicker)
  expiryTicker = undefined
}

const syncExpiredGuestOrders = () => {
  if (isLoggedIn.value) return
  for (const order of orders.value) {
    if (statusValue(order.payment_status) === 'pending' && paymentStatus(order) === 'expired') {
      order.payment_status = 'expired'
      updateGuestOrder(order.id, { payment_status: 'expired' })
    }
  }
}

watch(
  hasActivePendingExpiry,
  (active) => {
    stopExpiryTicker()
    if (!active) return
    expiryTicker = setInterval(() => {
      now.value = Date.now()
      syncExpiredGuestOrders()
      if (!hasActivePendingExpiry.value) stopExpiryTicker()
    }, 1000)
  },
  { immediate: true },
)

const lineTotal = (item) => Number(item.price || 0) * Number(item.quantity || 0)
const shippingCostLabel = (cost) =>
  cost === null || cost === undefined || cost === ''
    ? '—'
    : Number(cost) === 0
      ? t('orders.free')
      : formatPrice(cost)
const variantLabel = (item) =>
  item.variant_name || (typeof item.variant === 'object' ? item.variant?.name : item.variant) || ''

const isInProgressOrder = (order) => {
  const payment = paymentStatus(order)
  return payment !== 'pending' && payment !== 'expired' && statusValue(order.shipping_status) !== 'shipped'
}

const isShippedOrder = (order) =>
  paymentStatus(order) !== 'expired' && statusValue(order.shipping_status) === 'shipped'

const filterCounts = computed(() => ({
  all: orders.value.length,
  pending: orders.value.filter((order) => paymentStatus(order) === 'pending').length,
  progress: orders.value.filter(isInProgressOrder).length,
  shipped: orders.value.filter(isShippedOrder).length,
  expired: orders.value.filter((order) => paymentStatus(order) === 'expired').length,
}))

const filteredOrders = computed(() => {
  if (deliveryFilter.value === 'all') return orders.value
  if (deliveryFilter.value === 'pending')
    return orders.value.filter((order) => paymentStatus(order) === 'pending')
  if (deliveryFilter.value === 'expired')
    return orders.value.filter((order) => paymentStatus(order) === 'expired')
  if (deliveryFilter.value === 'shipped') return orders.value.filter(isShippedOrder)
  return orders.value.filter(isInProgressOrder)
})

const groupedOrders = computed(() => {
  const groups = []
  const byKey = new Map()
  for (const order of filteredOrders.value) {
    const key = dateKey(order.created_at)
    let group = byKey.get(key)
    if (!group) {
      group = { key, label: formatDate(order.created_at), orders: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.orders.push(order)
  }
  return groups
})

const selectedFilterLabel = computed(
  () =>
    filterOptions.value.find((option) => option.value === deliveryFilter.value)?.label ||
    t('orders.all'),
)

const syncPendingGuestOrders = async () => {
  const pendingOrders = orders.value.filter(
    (order) => paymentStatus(order) === 'pending' && Boolean(getGuestOrderToken(order.id)),
  )
  if (!pendingOrders.length) return

  let updated = false
  await Promise.all(
    pendingOrders.map(async (order) => {
      try {
        const result = await verifyOrderPayment(order.id)
        if (pageUnmounted) return
        const nextStatus = statusValue(result?.status)
        if (nextStatus === 'paid' || nextStatus === 'expired') {
          updated = true
        }
      } catch (error) {
        if (pageUnmounted) return
        if (error?.status === 409 || /expired/i.test(error?.message || '')) {
          updateGuestOrder(order.id, { payment_status: 'expired' })
          updated = true
        }
      }
    }),
  )

  if (!pageUnmounted && !isLoggedIn.value && updated) {
    now.value = Date.now()
    orders.value = getGuestOrders(now.value)
  }
}

const loadOrders = async () => {
  if (requestInFlight.value) return
  requestInFlight.value = true
  isLoading.value = true
  errorMessage.value = ''
  now.value = Date.now()
  isLoggedIn.value = isAuthenticated()

  try {
    if (isLoggedIn.value) {
      orders.value = await getOrders()
    } else {
      orders.value = getGuestOrders(now.value)
      void syncPendingGuestOrders()
    }
  } catch (error) {
    if (error.status === 401) {
      clearSession()
      isLoggedIn.value = false
      orders.value = getGuestOrders(now.value)
      void syncPendingGuestOrders()
      return
    }
    errorMessage.value = t('orders.loadError')
  } finally {
    requestInFlight.value = false
    isLoading.value = false
  }
}

const handleOrdersSync = () => {
  const authed = isAuthenticated()
  if (authed !== isLoggedIn.value) {
    void loadOrders()
  } else if (!authed) {
    now.value = Date.now()
    orders.value = getGuestOrders(now.value)
  }
}

onMounted(() => {
  void loadOrders()
  window.addEventListener('auth-updated', handleOrdersSync)
  window.addEventListener('storage', handleOrdersSync)
})

onUnmounted(() => {
  pageUnmounted = true
  stopExpiryTicker()
  window.removeEventListener('auth-updated', handleOrdersSync)
  window.removeEventListener('storage', handleOrdersSync)
})
</script>

<template>
  <main
    id="main-content"
    tabindex="-1"
    class="mx-auto w-full min-w-0 max-w-[1040px] px-5 py-8 pb-28 sm:px-8 sm:py-12 md:pb-16"
  >
    <header class="relative mb-5 flex min-h-11 items-center justify-center sm:mb-8">
      <h1 class="!m-0 text-center">
        {{ t('footer.myOrder') }}
        <span
          v-if="!isLoading && !errorMessage"
          class="text-lg font-medium text-muted tabular-nums sm:text-xl"
          >({{ orders.length }})</span
        >
      </h1>
      <Button
        as-child
        variant="outline"
        size="icon"
        class="absolute right-0 size-11 shrink-0 rounded-full"
        :title="t('orders.back')"
      >
        <RouterLink to="/products" :aria-label="t('orders.back')">
          <svg :class="iconClass" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="icons.bag" />
          </svg>
        </RouterLink>
      </Button>
    </header>

    <div
      v-if="isLoading"
      class="grid gap-4"
      aria-busy="true"
      role="status"
      :aria-label="t('orders.loading')"
    >
      <div
        v-for="placeholder in 3"
        :key="placeholder"
        class="grid gap-6 rounded-2xl border border-line p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-center sm:p-6"
      >
        <div class="grid gap-3">
          <Skeleton class="h-5 w-40 max-w-full" /><Skeleton class="h-4 w-28" />
        </div>
        <div class="flex items-center justify-around gap-4">
          <Skeleton v-for="step in 3" :key="step" class="size-10 shrink-0 rounded-full" />
        </div>
        <Skeleton class="hidden h-6 w-20 sm:block" />
      </div>
    </div>
    <Alert
      v-else-if="errorMessage"
      class="flex flex-wrap items-center justify-between gap-4 border-danger-line bg-danger-soft"
    >
      <AlertTitle>{{ errorMessage }}</AlertTitle>
      <Button
        variant="outline"
        class="min-h-11 gap-2 rounded-full"
        :disabled="requestInFlight"
        @click="loadOrders"
      >
        <svg :class="iconClass" viewBox="0 0 24 24" aria-hidden="true">
          <path :d="icons.refresh" />
        </svg>
        {{ t('orders.tryAgain') }}
      </Button>
    </Alert>
    <Empty v-else-if="!orders.length" class="min-h-72 gap-5 rounded-2xl border-solid">
      <span class="flex size-16 items-center justify-center rounded-2xl bg-accent-soft text-muted">
        <svg :class="[iconClass, 'size-8']" viewBox="0 0 24 24" aria-hidden="true">
          <path :d="icons.box" />
        </svg>
      </span>
      <EmptyTitle class="text-lg">{{ t('orders.noOrdersTitle') }}</EmptyTitle>
      <Button as-child class="min-h-11 rounded-full">
        <RouterLink to="/products"
          >{{ t('orders.shopProducts')
          }}<svg :class="iconClass" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="icons.arrow" /></svg
        ></RouterLink>
      </Button>
    </Empty>
    <Tabs v-else v-model="deliveryFilter" class="w-full min-w-0">
      <TabsList
        :aria-label="t('orders.filterByDelivery')"
        class="flex w-full max-w-full min-w-0 items-center gap-1.5 overflow-x-auto rounded-none bg-transparent p-0 py-0.5 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <TabsTrigger
          v-for="option in filterOptions"
          :key="option.value"
          :value="option.value"
          :aria-label="`${option.label}: ${orderCount(filterCounts[option.value])}`"
          class="min-h-9 shrink-0 gap-1.5 rounded-full bg-accent-soft px-3.5 py-1.5 text-xs font-semibold text-ink shadow-none transition-all duration-150 hover:bg-line/70 hover:text-ink data-[state=active]:bg-ink data-[state=active]:text-white data-[state=active]:shadow-xs sm:min-h-10 sm:px-4 sm:text-sm"
        >
          <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
            >{{ option.label
            }}<span class="text-xs tabular-nums opacity-70" aria-hidden="true">{{
              filterCounts[option.value]
            }}</span></span
          >
        </TabsTrigger>
      </TabsList>
      <p class="sr-only" role="status">
        {{
          withValues('orders.showing', {
            count: orderCount(filteredOrders.length),
            filter: selectedFilterLabel,
          })
        }}
      </p>
      <TabsContent v-for="option in filterOptions" :key="option.value" :value="option.value">
        <Empty
          v-if="!filteredOrders.length"
          class="min-h-60 gap-4 rounded-2xl border-solid px-4 text-center sm:min-h-64 sm:gap-5"
        >
          <svg :class="[iconClass, 'size-9 text-muted']" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="icons.box" />
          </svg>
          <EmptyTitle>{{
            withValues('orders.noFilteredOrders', { filter: selectedFilterLabel })
          }}</EmptyTitle>
          <Button variant="outline" class="min-h-11 rounded-full" @click="deliveryFilter = 'all'">{{
            t('orders.showAll')
          }}</Button>
        </Empty>
        <div v-else class="grid gap-5">
          <section v-for="group in groupedOrders" :key="group.key" class="grid gap-2.5">
            <div class="flex items-center gap-1.5 px-1 text-xs font-bold text-ink">
              <svg :class="[iconClass, 'size-3.5 text-muted']" viewBox="0 0 24 24" aria-hidden="true">
                <path :d="icons.calendar" />
              </svg>
              <time :datetime="group.key !== 'unknown' ? group.key : undefined">{{
                group.label
              }}</time>
            </div>
            <div class="grid gap-2.5">
              <article
                v-for="(order, index) in group.orders"
                :key="order.id || order.order_number"
                class="min-w-0 overflow-hidden rounded-2xl bg-paper ring-1 ring-line/60"
                :aria-labelledby="`order-${order.id || `${group.key}-${index}`}`"
              >
                <details class="group/order">
                  <summary
                    class="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-3.5 py-3 transition-colors hover:bg-accent-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink motion-reduce:transition-none sm:px-4 sm:py-3.5 [&::-webkit-details-marker]:hidden"
                  >
                    <div class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h2
                        :id="`order-${order.id || `${group.key}-${index}`}`"
                        class="m-0 text-sm font-semibold leading-snug tracking-tight wrap-anywhere sm:text-base"
                      >
                      {{ order.order_number || `#${order.id}` }}
                    </h2>
                    <Badge
                      v-if="hasPaymentStatus(order)"
                      :variant="statusVariant(paymentStatus(order))"
                      class="w-fit"
                      :aria-label="`${t('orders.payment')}: ${statusLabel(paymentStatus(order))}`"
                    >
                      {{ t('orders.payment') }}: {{ statusLabel(paymentStatus(order)) }}
                    </Badge>
                    <span
                      v-if="remainingPaymentSeconds(order) !== null"
                      class="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning tabular-nums"
                      role="timer"
                    >
                      <svg :class="[iconClass, 'size-3.5']" viewBox="0 0 24 24" aria-hidden="true">
                        <path :d="icons.clock" />
                      </svg>
                      {{
                        withValues('orders.expiresIn', {
                          time: formatCountdown(remainingPaymentSeconds(order)),
                        })
                      }}
                    </span>
                  </div>
                  <div class="flex items-center gap-2.5">
                    <span
                      class="text-base font-semibold text-sale tabular-nums"
                      :aria-label="`${t('orders.orderTotal')}: ${formatPrice(order.total_amount)}`"
                      >{{ formatPrice(order.total_amount) }}</span
                    >
                    <svg
                      :class="[
                        iconClass,
                        'size-4 text-muted transition-transform group-open/order:rotate-180 motion-reduce:transition-none',
                      ]"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path :d="icons.chevron" />
                    </svg>
                  </div>
                  <div
                    v-if="paymentStatus(order) === 'pending'"
                    class="col-span-full mt-1 flex flex-col items-stretch gap-2 rounded-xl bg-accent-soft/50 px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3"
                  >
                    <p class="m-0 text-xs leading-relaxed text-muted">
                      {{ t('orders.paymentPendingNotice') }}
                    </p>
                    <Button
                      v-if="canPayOrder(order)"
                      type="button"
                      size="sm"
                      class="min-h-9 w-full rounded-full sm:w-auto"
                      @click.stop.prevent="openPayment(order)"
                    >
                      {{ t('orders.resumePayment') }}
                    </Button>
                  </div>
                </summary>
                <div class="border-t border-line px-3.5 pt-3.5 pb-4 sm:px-4 sm:pb-4">
                  <StepperRoot
                    v-if="
                      paymentStatus(order) !== 'pending' &&
                      paymentStatus(order) !== 'expired' &&
                      shippingStep(order.shipping_status)
                    "
                    :model-value="shippingStep(order.shipping_status)"
                    :linear="false"
                    as="ol"
                    class="m-0 mb-4 flex list-none p-0"
                    :aria-label="`${t('orders.delivery')}: ${statusLabel(order.shipping_status)}`"
                  >
                    <StepperItem
                      v-for="(step, stepIndex) in shippingSteps"
                      :key="step.value"
                      v-slot="{ state }"
                      as="li"
                      :step="stepIndex + 1"
                      class="group/step relative flex min-w-0 flex-1 flex-col items-center gap-2"
                      :title="t(`orders.status.${step.value}`)"
                    >
                      <StepperIndicator
                        class="relative z-10 flex size-9 items-center justify-center rounded-full bg-accent-soft text-muted ring-4 ring-paper group-data-[state=active]/step:bg-ink group-data-[state=active]/step:text-paper group-data-[state=completed]/step:bg-success-soft group-data-[state=completed]/step:text-success sm:size-10"
                        aria-hidden="true"
                      >
                        <svg :class="iconClass" viewBox="0 0 24 24">
                          <path :d="icons[step.icon]" />
                        </svg>
                        <span
                          v-if="state === 'completed'"
                          class="absolute -right-1 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-success text-paper ring-2 ring-paper"
                          ><svg :class="[iconClass, 'size-2.5 stroke-2']" viewBox="0 0 24 24">
                            <path :d="icons.check" /></svg
                        ></span>
                      </StepperIndicator>
                      <StepperTitle
                        as="span"
                        class="text-center text-[11px] leading-relaxed text-muted group-data-[state=active]/step:font-semibold group-data-[state=active]/step:text-ink sm:text-xs"
                        >{{ t(`orders.status.${step.value}`) }}</StepperTitle
                      >
                      <StepperSeparator
                        v-if="stepIndex < shippingSteps.length - 1"
                        class="absolute top-[1.125rem] right-[calc(-50%+1.35rem)] left-[calc(50%+1.35rem)] h-px bg-line data-[state=completed]:bg-success-line sm:top-5 sm:right-[calc(-50%+1.5rem)] sm:left-[calc(50%+1.5rem)]"
                      />
                    </StepperItem>
                  </StepperRoot>
                  <Badge
                    v-else-if="
                      paymentStatus(order) !== 'pending' && paymentStatus(order) !== 'expired'
                    "
                    :variant="statusVariant(order.shipping_status)"
                    class="mb-4 w-fit gap-2"
                    :aria-label="`${t('orders.delivery')}: ${statusLabel(order.shipping_status)}`"
                  >
                    <svg :class="[iconClass, 'size-4']" viewBox="0 0 24 24" aria-hidden="true">
                      <path :d="icons.truck" /></svg
                    >{{ statusLabel(order.shipping_status) }}
                  </Badge>
                <template v-if="(order.items || []).length">
                  <div class="mb-4 flex items-center gap-2 text-xs text-muted">
                    <svg :class="[iconClass, 'size-4']" viewBox="0 0 24 24" aria-hidden="true">
                      <path :d="icons.bag" />
                    </svg>
                    {{ itemCount((order.items || []).length) }}
                  </div>
                  <ul class="m-0 grid list-none gap-4 p-0" :aria-label="t('orders.items')">
                    <li
                      v-for="(item, itemIndex) in order.items || []"
                      :key="itemIndex"
                      class="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3"
                    >
                      <span
                        class="flex size-11 items-center justify-center rounded-lg bg-accent-soft text-muted"
                        aria-hidden="true"
                        ><svg :class="iconClass" viewBox="0 0 24 24"><path :d="icons.box" /></svg
                      ></span>
                      <div class="grid min-w-0 gap-0.5">
                        <strong class="text-sm font-semibold leading-relaxed wrap-anywhere">{{
                          item.name
                        }}</strong>
                        <span v-if="variantLabel(item)" class="text-xs text-muted wrap-anywhere">{{
                          variantLabel(item)
                        }}</span>
                        <span class="text-xs text-muted"
                          >{{ item.quantity }} × {{ formatPrice(item.price) }}</span
                        >
                      </div>
                      <span class="text-sm font-semibold text-sale tabular-nums">{{
                        formatPrice(lineTotal(item))
                      }}</span>
                      <div
                        v-if="
                          isLoggedIn &&
                          item.product_id &&
                          paymentStatus(order) === 'paid' &&
                          statusValue(order.shipping_status) === 'shipped'
                        "
                        class="col-span-2 col-start-2"
                      >
                        <p
                          v-if="item.already_reviewed || reviewedProducts.has(item.product_id)"
                          role="status"
                          class="text-sm text-muted"
                        >
                          {{ t('reviews.reviewed') }}
                        </p>
                        <Button
                          v-else
                          type="button"
                          variant="outline"
                          size="sm"
                          @click="reviewItem = item"
                          >{{ t('reviews.write') }}</Button
                        >
                      </div>
                    </li>
                  </ul>
                  <Separator class="my-5" />
                </template>
                <dl
                  class="m-0 flex flex-wrap items-center justify-end gap-x-5 gap-y-3 text-xs text-muted"
                >
                  <div class="flex flex-wrap items-center gap-2" :title="t('orders.delivery')">
                    <dt>
                      <span class="sr-only">{{ t('orders.delivery') }}</span
                      ><svg :class="[iconClass, 'size-4']" viewBox="0 0 24 24" aria-hidden="true">
                        <path :d="icons.truck" />
                      </svg>
                    </dt>
                    <dd class="m-0 flex flex-wrap items-center gap-2">
                      <span v-if="order.logistic" class="wrap-anywhere">{{ order.logistic }}</span
                      ><span class="font-semibold text-sale tabular-nums">{{
                        shippingCostLabel(order.shipping_cost)
                      }}</span>
                    </dd>
                  </div>
                </dl>
                <Button
                  v-if="canPayOrder(order)"
                  type="button"
                  class="mt-5 min-h-11 w-full rounded-full sm:w-auto"
                  @click="openPayment(order)"
                >
                  {{ t('orders.resumePayment') }}
                </Button>
                </div>
              </details>
              </article>
            </div>
          </section>
        </div>
      </TabsContent>
    </Tabs>
    <Dialog
      :open="Boolean(reviewItem)"
      @update:open="
        (open) => {
          if (!open) reviewItem = null
        }
      "
    >
      <DialogContent class="max-h-[90dvh] max-w-md overflow-y-auto">
        <DialogTitle>{{ t('reviews.write') }}</DialogTitle>
        <DialogDescription>{{ reviewItem?.name }}</DialogDescription>
        <OrderReviewForm
          v-if="reviewItem"
          :key="reviewItem.product_id"
          :product-id="reviewItem.product_id"
          @reviewed="finishReview"
        />
        <DialogClose as-child
          ><Button type="button" variant="outline">{{ t('checkout.close') }}</Button></DialogClose
        >
      </DialogContent>
    </Dialog>
  </main>
</template>
