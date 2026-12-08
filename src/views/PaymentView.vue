<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { clearCart } from '../services/cartService'
import { generateOrderPayment, verifyOrderPayment } from '../services/orderService'
import { t } from '../services/i18n'
import { validationMessage as apiError } from '../utils/apiErrors'
import { Button } from '../components/ui/button.js'
import { CheckoutFeedback, Skeleton } from '../components/ui/feedback.js'
import StoreIcon from '../components/icons/StoreIcon.vue'

const route = useRoute()
const orderId = computed(() => String(route.params.orderId || '').trim())
const initialState = typeof window !== 'undefined' ? window.history.state || {} : {}
const orderNumber = ref(initialState.orderNumber || (orderId.value ? `#${orderId.value}` : ''))
const fallbackAmount = ref(Number(initialState.amount) || 0)
const backTarget = computed(() => (initialState.from === '/orders' ? '/orders' : '/checkout'))
const backLabel = computed(() =>
  backTarget.value === '/orders' ? t('orders.backToOrders') : t('checkout.backToCheckout'),
)

const errorMessage = ref('')
const paymentWarning = ref('')
const paymentQrImage = ref('')
const paymentDetails = ref(null)
const paymentAction = ref('')
const paymentCompleted = ref(false)
const paymentExpired = ref(false)
const isVerifying = ref(false)
const isLoadingQr = ref(true)
const remainingSeconds = ref(0)
const countdownDuration = ref(1)

let countdownTimer
let paymentPollTimer
let paymentCheckController
let paymentSession = 0
let pageUnmounted = false

const qrTimeUp = computed(() => paymentDetails.value !== null && remainingSeconds.value === 0)
const isMobileDevice =
  typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
const canOpenAbaApp = computed(
  () =>
    isMobileDevice &&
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
  return `${minutes}:${seconds}`
})
const countdownProgress = computed(() =>
  Math.min(100, (remainingSeconds.value / countdownDuration.value) * 100),
)
const formatPrice = (price) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(price) || 0)
const displayAmount = computed(() =>
  formatPrice(paymentDetails.value?.amount ?? fallbackAmount.value),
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
  if (!pageUnmounted && !paymentCompleted.value && !paymentExpired.value) {
    paymentPollTimer = setTimeout(checkPayment, delay)
  }
}

const startOrderPayment = async () => {
  if (!orderId.value || pageUnmounted) return
  stopPaymentPolling()
  errorMessage.value = ''
  paymentWarning.value = ''
  paymentCompleted.value = false
  paymentExpired.value = false
  paymentAction.value = ''
  paymentDetails.value = null
  if (paymentQrImage.value) {
    URL.revokeObjectURL(paymentQrImage.value)
    paymentQrImage.value = ''
  }
  isLoadingQr.value = true
  const session = paymentSession
  try {
    const payment = await generateOrderPayment(orderId.value)
    if (pageUnmounted || session !== paymentSession) return
    paymentDetails.value = payment
    paymentQrImage.value = payment.qr_image
    startPaymentCountdown(payment.expires_at)
    schedulePaymentCheck()
    if (canOpenAbaApp.value) {
      try {
        window.location.assign(payment.deeplink_url)
      } catch {
        // Keep manual button and QR available.
      }
    }
  } catch (error) {
    if (pageUnmounted || session !== paymentSession) return
    if (
      [404, 409, 422].includes(error?.status) ||
      /expired|not pending/i.test(error?.message || '')
    ) {
      clearPendingOrder()
      paymentExpired.value = true
    }
    errorMessage.value = apiError(error, t('checkout.khqrError'))
  } finally {
    if (session === paymentSession) isLoadingQr.value = false
  }
}

const PENDING_ORDER_KEY = 'mongkol_pending_order'
const clearPendingOrder = () => {
  try {
    localStorage.removeItem(PENDING_ORDER_KEY)
  } catch {
    // Ignore storage errors.
  }
}

const checkPayment = async () => {
  if (
    pageUnmounted ||
    !orderId.value ||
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
    const result = await verifyOrderPayment(orderId.value, { signal: controller.signal })
    if (pageUnmounted || session !== paymentSession) return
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
    if (pageUnmounted || session !== paymentSession || error.name === 'AbortError') return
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

onMounted(() => {
  void startOrderPayment()
})

onUnmounted(() => {
  pageUnmounted = true
  stopPaymentPolling()
  if (paymentQrImage.value) URL.revokeObjectURL(paymentQrImage.value)
})
</script>

<template>
  <main id="main-content" tabindex="-1" class="store-container pt-8 pb-16">
    <div class="mx-auto max-w-[480px]">
      <div v-if="paymentCompleted" class="grid gap-6 rounded-3xl border border-line bg-paper p-6 text-center shadow-[0_6px_24px_rgba(17,17,17,0.06)] sm:p-8">
        <span class="mx-auto flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
          <StoreIcon name="check" class="size-7" />
        </span>
        <div class="grid gap-1.5">
          <h1 class="m-0 text-2xl font-semibold tracking-tight text-ink">
            {{ t('checkout.orderCompleted') }}
          </h1>
          <p class="m-0 text-sm leading-relaxed text-muted">
            {{ t('checkout.paymentConfirmedThanks') }}
          </p>
        </div>
        <div class="grid gap-2 rounded-2xl border border-line bg-accent-soft/60 p-4 text-sm">
          <div class="flex items-center justify-between gap-3">
            <span class="text-muted">{{ t('checkout.orderNumber') }}</span>
            <strong class="font-semibold text-ink">{{ orderNumber }}</strong>
          </div>
          <div class="flex items-center justify-between gap-3">
            <span class="text-muted">{{ t('checkout.total') }}</span>
            <strong class="font-semibold text-sale tabular-nums">{{ displayAmount }}</strong>
          </div>
        </div>
        <div class="grid gap-2.5 sm:grid-cols-2">
          <Button as-child variant="outline" size="lg" class="rounded-full">
            <RouterLink to="/orders">{{ t('profile.myOrders') }}</RouterLink>
          </Button>
          <Button as-child size="lg" class="rounded-full">
            <RouterLink to="/products">{{ t('checkout.continueShopping') }}</RouterLink>
          </Button>
        </div>
      </div>

      <div
        v-else
        class="rounded-3xl border border-line bg-paper p-6 font-sans text-[#314865] shadow-[0_6px_24px_rgba(17,17,17,0.06)] sm:p-8"
      >
        <header class="flex items-center gap-3.5">
          <RouterLink
            :to="backTarget"
            class="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-ink transition-colors hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            :aria-label="backLabel"
          >
            <StoreIcon name="back" class="size-5" />
          </RouterLink>
          <h1 class="m-0 text-xl font-semibold tracking-tight text-[#314865]">ABA KHQR</h1>
          <div
            v-if="paymentDetails"
            class="ml-auto flex items-center gap-2 text-base font-semibold text-[#333] tabular-nums"
            role="timer"
            aria-label="Time left to scan QR"
            aria-live="off"
          >
            <span
              class="relative h-[26px] w-[26px] flex-[0_0_26px] rounded-full bg-[conic-gradient(#21b9cd_var(--progress),#e8edef_0)] after:absolute after:inset-[5px] after:rounded-full after:bg-white after:content-['']"
              :style="{ '--progress': countdownProgress + '%' }"
              aria-hidden="true"
            />
            <span>{{ countdownLabel }}</span>
          </div>
        </header>

        <div class="pt-4 text-center">
          <div
            v-if="paymentDetails && !paymentExpired && !qrTimeUp"
            class="mx-auto mt-6 mb-6 w-[260px] max-w-full overflow-hidden rounded-[20px] bg-white text-left shadow-[0_8px_24px_#00000012]"
          >
            <div
              class="relative flex h-11 items-center justify-center bg-[#e21a1a] after:absolute after:top-full after:right-0 after:border-t-[18px] after:border-t-[#e21a1a] after:border-l-[18px] after:border-l-transparent after:content-['']"
            >
              <img src="/aba-khqr-header.svg" alt="KHQR" width="60" height="14" />
            </div>
            <div class="border-b border-dashed border-[#a7a7a7] px-[30px] pt-6 pb-[15px]">
              <p
                v-if="paymentDetails.merchant_name"
                class="m-0 mb-1 text-[13px] leading-[1.4] text-[#314865] [overflow-wrap:anywhere]"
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
            <div class="relative mx-auto my-3 aspect-square w-56 max-w-[calc(100%-24px)]">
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
            class="m-0 text-base leading-relaxed text-[#737373]"
          >
            {{ t('checkout.scanWithApp') }}
          </p>

          <div
            v-if="isLoadingQr && !paymentDetails && !errorMessage"
            class="flex justify-center py-8"
            role="status"
            :aria-label="t('checkout.preparingQr')"
          >
            <Skeleton class="size-60 rounded-2xl" />
          </div>

          <p
            v-if="paymentDetails && !paymentExpired"
            class="mt-4 text-xs leading-relaxed text-[#677281]"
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
              paymentExpired
                ? ''
                : paymentDetails
                  ? t('checkout.checkPaymentAgain')
                  : t('checkout.retryAddresses')
            "
            :busy="isVerifying || isLoadingQr"
            @retry="paymentDetails && !paymentExpired ? checkPayment() : startOrderPayment()"
          />

          <div class="mx-auto mt-6 grid w-full max-w-[280px] gap-3">
            <a
              v-if="canOpenAbaApp"
              :href="paymentDetails.deeplink_url"
              class="block w-full rounded-full bg-accent p-3.5 text-center text-sm font-semibold text-white no-underline hover:bg-accent-hover"
            >
              {{ t('checkout.openAba') }}
            </a>
            <RouterLink
              :to="backTarget"
              class="block w-full rounded-full border border-line bg-transparent p-3.5 text-center text-sm font-semibold text-ink no-underline transition-colors hover:bg-accent-soft"
            >
              {{ backLabel }}
            </RouterLink>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>
