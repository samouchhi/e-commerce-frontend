<script setup>
import StoreIcon from './icons/StoreIcon.vue'
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { PopoverRoot, PopoverTrigger, PopoverPortal, PopoverContent } from 'reka-ui'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose } from './ui/dialog.js'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from './ui/dropdown-menu.js'
import { Button } from './ui/button.js'
import { Separator } from './ui/field.js'
import { Alert, Empty, EmptyTitle, EmptyDescription, Skeleton } from './ui/feedback.js'
import { Spinner } from './ui/spinner.js'
import CartRowsSkeleton from './CartRowsSkeleton.vue'
import { formatPrice } from '../utils/pricing'
import { optionLabel } from '../utils/productDetail'
import { t } from '../services/i18n'
const props = defineProps({
  open: Boolean,
  items: Array,
  products: Array,
  warnings: Object,
  pendingRemoval: Object,
  subtotal: Number,
  canCheckout: Boolean,
  isLoggedIn: Boolean,
  loading: Boolean,
  error: String,
  imageUrl: Function,
})
const emit = defineEmits([
  'update:open',
  'quantity',
  'variant',
  'remove',
  'confirmRemoval',
  'cancelRemoval',
  'clear',
  'retry',
  'closeAutoFocus',
])
const clearRequested = ref(false)
const failedImages = ref(new Set())
const expanded = ref(false)
const isDragging = ref(false)
const dragHeightPx = ref(null)
const dragOffsetY = ref(0)

let dragState = null

const resetSheetDrag = () => {
  expanded.value = false
  isDragging.value = false
  dragHeightPx.value = null
  dragOffsetY.value = 0
  dragState = null
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) resetSheetDrag()
  },
)

const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth < 768

const onDragStart = (event) => {
  if (!isMobileViewport()) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  if (event.target?.closest?.('button:not([data-sheet-handle]), a, input, select')) return
  const drawer = document.getElementById('bag-drawer')
  if (!drawer) return
  event.currentTarget?.setPointerCapture?.(event.pointerId)
  dragState = {
    pointerId: event.pointerId,
    startY: event.clientY,
    startTime: Date.now(),
    startHeight: drawer.getBoundingClientRect().height,
    viewportHeight: window.innerHeight || drawer.getBoundingClientRect().height,
    moved: false,
    fromHandle: Boolean(event.target?.closest?.('[data-sheet-handle]')),
  }
}

const onDragMove = (event) => {
  if (!dragState || event.pointerId !== dragState.pointerId) return
  const deltaY = event.clientY - dragState.startY
  if (!dragState.moved && Math.abs(deltaY) < 4) return
  dragState.moved = true
  isDragging.value = true

  if (expanded.value) {
    const nextHeight = Math.min(
      dragState.viewportHeight,
      Math.max(dragState.viewportHeight * 0.45, dragState.startHeight - deltaY),
    )
    dragHeightPx.value = nextHeight
    dragOffsetY.value = 0
  } else if (deltaY < 0) {
    dragHeightPx.value = Math.min(dragState.viewportHeight, dragState.startHeight - deltaY)
    dragOffsetY.value = 0
  } else {
    dragHeightPx.value = null
    dragOffsetY.value = deltaY
  }
}

const onDragEnd = (event) => {
  if (!dragState || (event && event.pointerId !== dragState.pointerId)) return
  const state = dragState
  dragState = null
  const deltaY = event ? event.clientY - state.startY : 0
  const velocity = deltaY / Math.max(1, Date.now() - state.startTime)

  isDragging.value = false
  dragHeightPx.value = null
  dragOffsetY.value = 0

  if (!state.moved) {
    if (state.fromHandle) expanded.value = !expanded.value
    return
  }

  if (expanded.value) {
    if (deltaY > 220 || (deltaY > 110 && velocity > 0.75)) {
      close()
    } else if (deltaY > 50 || velocity > 0.35) {
      expanded.value = false
    }
  } else if (deltaY < -45 || velocity < -0.35) {
    expanded.value = true
  } else if (deltaY > 90 || (deltaY > 40 && velocity > 0.5)) {
    close()
  }
}

const sheetStyle = computed(() => {
  if (dragHeightPx.value !== null) {
    return {
      height: `${Math.round(dragHeightPx.value)}px`,
      maxHeight: '100dvh',
      animation: 'none',
      transition: 'none',
    }
  }
  if (dragOffsetY.value > 0) {
    return {
      transform: `translateY(${Math.round(dragOffsetY.value)}px)`,
      animation: 'none',
      transition: 'none',
    }
  }
  return undefined
})
const count = computed(() => props.items.reduce((total, item) => total + Number(item.quantity), 0))
const unavailableCount = computed(() => props.items.filter((item) => item.unavailable).length)
const productFor = (item) => props.products.find((product) => product.id === item.productId)
const stockFor = (item) =>
  Number(
    item.stockQty ??
      productFor(item)?.variants?.find((variant) => variant.id === item.variantId)?.stock_qty ??
      Infinity,
  )
const stockMessage = (item) =>
  props.warnings[item.variantId] ||
  (Number.isFinite(stockFor(item)) && item.quantity >= stockFor(item)
    ? t('cart.onlyAvailable').replace('{stock}', stockFor(item))
    : '')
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
const cancelRemoval = () => {
  clearRequested.value = false
  emit('cancelRemoval')
}
const confirmClear = () => {
  emit('clear')
  clearRequested.value = false
}
const close = () => {
  cancelRemoval()
  resetSheetDrag()
  emit('update:open', false)
}
</script>

<template>
  <Dialog :open="open" @update:open="!$event && close()">
    <DialogContent
      id="bag-drawer"
      sheet
      :class="[
        'md:max-w-[520px] max-md:transition-[height,max-height,border-radius] max-md:duration-250 max-md:ease-out',
        expanded && 'max-md:h-[100dvh] max-md:max-h-[100dvh] max-md:rounded-t-none',
      ]"
      :style="sheetStyle"
      @close-auto-focus="emit('closeAutoFocus', $event)"
    >
      <div
        class="shrink-0 touch-none select-none max-md:cursor-grab max-md:active:cursor-grabbing"
        @pointerdown="onDragStart"
        @pointermove="onDragMove"
        @pointerup="onDragEnd"
        @pointercancel="onDragEnd"
      >
        <button
          type="button"
          data-sheet-handle
          class="hidden w-full items-center justify-center pt-2.5 pb-1 focus-visible:outline-none max-md:flex"
          :aria-label="expanded ? t('cart.closeBag') : t('cart.yourItems')"
          :aria-expanded="expanded"
        >
          <span class="h-1 w-10 rounded-full bg-ink/20" aria-hidden="true" />
        </button>
        <header class="grid gap-2 px-4 pt-2 pb-3 md:pt-4 sm:px-5">
        <div class="flex items-center justify-between gap-3">
          <div class="grid gap-1">
            <DialogTitle class="m-0 flex items-center gap-2.5 text-base font-semibold tracking-tight sm:text-lg"
              ><span class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"><StoreIcon name="bag" class="size-4" /></span
              ><span>{{ t('cart.yourItems') }} ({{ count }})</span></DialogTitle
            ><DialogDescription class="sr-only">{{
              t(count === 1 ? 'cart.itemCount' : 'cart.itemsCount').replace('{count}', count)
            }}</DialogDescription>
          </div>
          <div class="flex items-center gap-2">
            <PopoverRoot v-if="items.length" v-model:open="clearRequested">
              <PopoverTrigger as-child>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="min-h-9 rounded-full border-sale bg-paper px-3 text-xs font-semibold text-sale hover:bg-sale hover:text-white focus-visible:ring-sale"
                  :aria-label="t('cart.clearCart')"
                  :title="t('cart.clearCart')"
                  :disabled="loading"
                  ><StoreIcon name="trash" /><span>{{ t('cart.remove') }}</span></Button
                >
              </PopoverTrigger>
              <PopoverPortal>
                <PopoverContent
                  side="bottom"
                  align="end"
                  :side-offset="8"
                  :collision-padding="12"
                  class="z-[60] w-64 rounded-2xl border border-line bg-paper p-3.5 text-ink shadow-[0_14px_36px_rgba(17,17,17,0.16)] focus:outline-none"
                >
                  <p class="m-0 text-sm font-semibold text-ink">{{ t('cart.clearTitle') }}</p>
                  <p class="mt-1 mb-3 text-xs leading-relaxed text-muted">
                    {{ t('cart.clearDescription') }}
                  </p>
                  <div class="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      class="min-h-8 rounded-full px-3 text-xs"
                      @click="clearRequested = false"
                      >{{ t('cart.cancel') }}</Button
                    >
                    <Button
                      type="button"
                      size="sm"
                      class="min-h-8 rounded-full bg-sale px-3 text-xs text-white hover:bg-red-700"
                      @click="confirmClear"
                      >{{ t('cart.remove') }}</Button
                    >
                  </div>
                </PopoverContent>
              </PopoverPortal>
            </PopoverRoot>
            <DialogClose as-child
              ><Button
                type="button"
                variant="ghost"
                size="icon"
                class="size-10 shrink-0 rounded-full"
                id="bag-close"
                :aria-label="t('cart.closeBag')"
                ><svg
                  class="fill-none stroke-current stroke-[1.5]"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="m6 6 12 12M6 18 18 6" /></svg></Button
            ></DialogClose>
          </div>
        </div>
        <Alert v-if="error" variant="error"
          ><div class="flex flex-wrap items-center justify-between gap-3">
            <p class="m-0 text-sm">{{ error }}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="loading"
              @click="emit('retry')"
              >{{ t('checkout.retryAddresses') }}</Button
            >
          </div></Alert
        >
        <Alert v-if="unavailableCount" variant="error"
          ><p class="m-0 text-sm text-danger">
            {{
              t(
                unavailableCount === 1 ? 'cart.oneItemNeedsRemoval' : 'cart.manyItemsNeedRemoval',
              ).replace('{count}', unavailableCount)
            }}
          </p></Alert
        >
        </header>
      </div>
      <Separator />
      <div
        class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5"
        :aria-busy="loading"
      >
        <CartRowsSkeleton v-if="loading" compact :count="items.length || 2" />
        <Empty v-if="!items.length && !loading" class="my-auto border-0 p-0">
          <svg
            class="mb-2 size-12 fill-none stroke-muted stroke-[1]"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M5 8h14l1 13H4L5 8ZM9 8V6a3 3 0 0 1 6 0v2" />
          </svg>
          <EmptyTitle class="text-xl">{{ t('cart.empty') }}</EmptyTitle
          ><EmptyDescription>{{ t('cart.emptyHelp') }}</EmptyDescription>
          <Button as-child size="lg" class="mt-3 rounded-full"
            ><RouterLink to="/products" @click="close">{{
              t('checkout.continueShopping')
            }}</RouterLink></Button
          >
        </Empty>
        <template v-if="!loading">
          <article v-for="item in items" :key="item.variantId" class="grid min-w-0 gap-3">
            <div
              class="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[4rem_minmax(0,1fr)]"
            >
              <div
                class="grid aspect-square place-items-center self-start overflow-hidden rounded-lg bg-accent-soft"
              >
                <img
                  v-if="imageUrl(item) && !failedImages.has(imageUrl(item))"
                  class="size-full object-contain"
                  :src="imageUrl(item)"
                  :alt="item.productName"
                  @error="failedImages.add(imageUrl(item))"
                /><span v-else class="px-2 text-center text-xs text-muted">{{
                  t('cart.noImage')
                }}</span>
              </div>
              <div class="grid min-w-0 content-start gap-1.5">
                <div class="flex items-start justify-between gap-2">
                  <strong class="min-w-0 text-base font-semibold leading-snug wrap-anywhere">{{
                    item.productName
                  }}</strong
                  ><PopoverRoot
                    :open="pendingRemoval?.variantId === item.variantId"
                    @update:open="$event ? emit('remove', item) : emit('cancelRemoval')"
                  >
                    <PopoverTrigger as-child>
                      <Button
                        type="button"
                        size="icon"
                        class="size-9 shrink-0 rounded-full bg-sale text-white hover:bg-red-700 focus-visible:ring-sale"
                        :aria-label="`${t('cart.removeFromBag')}: ${item.productName}`"
                        :disabled="loading"
                        ><svg
                          class="fill-none stroke-current stroke-[1.5]"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6m4-6v6" /></svg
                      ></Button>
                    </PopoverTrigger>
                    <PopoverPortal>
                      <PopoverContent
                        side="bottom"
                        align="end"
                        :side-offset="8"
                        :collision-padding="12"
                        class="z-[60] w-64 rounded-2xl border border-line bg-paper p-3.5 text-ink shadow-[0_14px_36px_rgba(17,17,17,0.16)] focus:outline-none"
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
                            @click="emit('cancelRemoval')"
                            >{{ t('cart.cancel') }}</Button
                          >
                          <Button
                            type="button"
                            size="sm"
                            class="min-h-8 rounded-full bg-sale px-3 text-xs text-white hover:bg-red-700"
                            @click="emit('confirmRemoval')"
                            >{{ t('cart.remove') }}</Button
                          >
                        </div>
                      </PopoverContent>
                    </PopoverPortal>
                  </PopoverRoot>
                </div>
                <p v-if="item.unavailable" class="m-0 text-sm text-danger" role="alert">
                  {{ t('cart.productUnavailable') }}
                </p>
                <DropdownMenu v-if="!item.unavailable">
                  <DropdownMenuTrigger as-child>
                    <button
                      type="button"
                      :disabled="loading"
                      :aria-label="`${t('checkout.productOption')}: ${item.productName}`"
                      class="inline-flex w-fit max-w-full cursor-pointer items-center justify-between gap-2.5 rounded-full border border-line bg-accent-soft/70 px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink/40 hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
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
                        emit('variant', item, String(variant.id))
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
                <div class="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                  <div v-if="!item.unavailable" class="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      class="size-9 rounded-full border-line"
                      :aria-label="`${t('cart.decreaseQuantity')}: ${item.productName}, ${item.variantName}`"
                      :disabled="loading || item.quantity <= 1"
                      @click="emit('quantity', item, item.quantity - 1)"
                      ><svg
                        class="fill-none stroke-current stroke-[1.5]"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path d="M5 12h14" /></svg></Button
                    ><span
                      class="min-w-6 text-center text-sm font-semibold tabular-nums"
                      aria-live="polite"
                      >{{ item.quantity }}</span
                    ><Button
                      type="button"
                      variant="outline"
                      size="icon"
                      class="size-9 rounded-full border-line"
                      :aria-label="`${t('cart.increaseQuantity')}: ${item.productName}, ${item.variantName}`"
                      :disabled="loading || item.quantity >= stockFor(item)"
                      @click="emit('quantity', item, item.quantity + 1)"
                      ><svg
                        class="fill-none stroke-current stroke-[1.5]"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path d="M12 5v14M5 12h14" /></svg
                    ></Button>
                  </div>
                  <span v-else class="text-sm text-danger">{{ t('cart.unavailable') }}</span>
                  <strong
                    :class="[
                      'text-lg font-semibold tabular-nums',
                      item.unavailable ? 'text-muted line-through' : 'text-sale',
                    ]"
                    >{{ formatPrice(item.price * item.quantity) }}</strong
                  >
                </div>
                <p
                  v-if="!item.unavailable && stockMessage(item)"
                  :class="['m-0 text-sm', warnings[item.variantId] ? 'text-danger' : 'text-muted']"
                  role="status"
                >
                  {{ stockMessage(item) }}
                </p>
              </div>
            </div>
            <Separator />
          </article>
        </template>
      </div>
      <footer
        v-if="items.length"
        class="grid shrink-0 gap-3 border-t border-line bg-paper px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:border-white/60 max-md:bg-white/55 sm:px-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="text-base font-semibold">{{ t('cart.total') }}</span
          ><Skeleton v-if="loading" class="h-8 w-24" /><strong
            v-else
            class="text-2xl font-semibold text-sale tabular-nums"
            >{{ formatPrice(subtotal) }}</strong
          >
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            class="min-h-12 rounded-full border-ink bg-paper text-ink hover:bg-accent-soft"
            @click="close"
          >
            {{ t('cart.cancel') }}
          </Button>
          <Button
            v-if="canCheckout && !error && !loading"
            as-child
            size="lg"
            class="min-h-12 rounded-full px-5"
            ><RouterLink to="/checkout" @click="close">{{ t('checkout.title') }}</RouterLink></Button
          >
          <Button
            v-else
            type="button"
            size="lg"
            class="min-h-12 rounded-full"
            :aria-busy="loading"
            disabled
          >
            <Spinner v-if="loading" data-icon="inline-start" />
            {{
              loading
                ? t('checkout.title')
                : error
                  ? t('cart.retryToCheckout')
                  : t('cart.fixCart')
            }}
          </Button>
        </div>
      </footer>
    </DialogContent>
  </Dialog>
</template>
