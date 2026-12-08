<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import StoreHero from '../layout/StoreHero.vue'
import { RouterLink } from 'vue-router'
import { t } from '../../services/i18n'

const AUTOPLAY_DELAY = 6000

const props = defineProps({
  banners: {
    type: Array,
    required: true,
  },
  fullWidth: Boolean,
})
const emit = defineEmits(['empty'])
const failedImages = ref(new Set())
const visibleBanners = computed(() =>
  props.banners.filter((banner) => !failedImages.value.has(banner.image)),
)

const track = ref(null)
const activeIndex = ref(0)
const autoplay = ref(false)
let autoplayTimer = null

const goTo = (index) => {
  const element = track.value
  const count = visibleBanners.value.length
  if (!element || !count) return

  const next = (index + count) % count
  activeIndex.value = next
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  element.scrollTo({
    left: next * element.clientWidth,
    behavior: reduceMotion ? 'auto' : 'smooth',
  })
}

const handleScroll = () => {
  const element = track.value
  if (!element?.clientWidth) return

  const index = Math.round(element.scrollLeft / element.clientWidth)
  if (index !== activeIndex.value) activeIndex.value = index
}

const startAutoplay = () => {
  if (autoplayTimer) clearInterval(autoplayTimer)
  if (!autoplay.value || visibleBanners.value.length < 2) return

  autoplayTimer = window.setInterval(() => {
    goTo(activeIndex.value + 1)
  }, AUTOPLAY_DELAY)
}
const stopAutoplay = () => {
  clearInterval(autoplayTimer)
  autoplayTimer = null
}
const navigate = (index) => {
  goTo(index)
  startAutoplay()
}
const alignTrack = () => {
  track.value?.scrollTo({ left: activeIndex.value * track.value.clientWidth, behavior: 'instant' })
}

onMounted(() => {
  autoplay.value = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  startAutoplay()
  window.addEventListener('resize', alignTrack)
})
onUnmounted(() => {
  stopAutoplay()
  window.removeEventListener('resize', alignTrack)
})

watch(
  () => visibleBanners.value.length,
  () => {
    activeIndex.value = 0
    if (track.value) track.value.scrollLeft = 0
    startAutoplay()
    if (!visibleBanners.value.length && props.banners.length) emit('empty')
  },
)
</script>

<template>
  <div
    v-if="visibleBanners.length"
    class="store-banner-carousel"
    @mouseenter="stopAutoplay"
    @mouseleave="startAutoplay"
    @focusin="stopAutoplay"
    @focusout="!$event.currentTarget.contains($event.relatedTarget) && startAutoplay()"
    role="region"
    aria-roledescription="carousel"
    :aria-label="t('home.featuredPromotions')"
  >
    <div
      ref="track"
      class="store-banner-track scrollbar-none flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth motion-reduce:scroll-auto"
      :class="{ 'rounded-2xl': !fullWidth }"
      tabindex="0"
      @pointerdown="stopAutoplay"
      @pointerup="startAutoplay"
      @pointercancel="startAutoplay"
      @keydown.left.prevent="navigate(activeIndex - 1)"
      @keydown.right.prevent="navigate(activeIndex + 1)"
      @scroll.passive="handleScroll"
    >
      <div
        v-for="(banner, index) in visibleBanners"
        :key="banner.id"
        class="relative flex-[0_0_100%] snap-center snap-always"
        role="group"
        :inert="index !== activeIndex"
        aria-roledescription="slide"
        :aria-label="
          t('home.bannerPosition')
            .replace('{index}', index + 1)
            .replace('{count}', visibleBanners.length)
        "
      >
        <RouterLink
          to="/products"
          class="block focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-accent"
          :class="{ 'rounded-xl': !fullWidth }"
        >
          <StoreHero
            :image="banner.image"
            :alt="banner.title || t('home.featuredPromotions')"
            :full-width="fullWidth"
            :priority="index === 0"
            @image-error="failedImages.add(banner.image)"
          />
        </RouterLink>
      </div>
    </div>
  </div>
</template>
