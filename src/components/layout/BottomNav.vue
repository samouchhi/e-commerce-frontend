<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { t } from '../../services/i18n'
import StoreIcon from '../icons/StoreIcon.vue'

const route = useRoute()
const props = defineProps({ isLoggedIn: Boolean })

const linkBase =
  'relative flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-[11px] leading-4 font-semibold no-underline transition-all duration-200 hover:text-accent-deep focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent motion-reduce:transition-none'
const linkClass = `${linkBase} text-muted`
const linkActiveClass = `${linkBase} bg-white/80 text-ink shadow-[0_2px_10px_rgba(17,17,17,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-black/5`

const tabs = computed(() => [
  { key: 'home', name: t('nav.home'), to: '/', match: (path) => path === '/' },
  {
    key: 'products',
    name: t('nav.products'),
    to: '/products',
    match: (path) => path.startsWith('/products'),
  },
  {
    key: 'promotions',
    name: t('nav.promotions'),
    to: '/promotion',
    match: (path) => path.startsWith('/promotion'),
  },
  {
    key: 'orders',
    name: t('nav.orders'),
    to: '/orders',
    match: (path) => path.startsWith('/orders'),
  },
  {
    key: 'profile',
    name: t('nav.profile'),
    to: props.isLoggedIn ? '/profile' : '/login',
    match: (path) =>
      [
        '/profile',
        '/addresses',
        '/login',
        '/change-password',
        '/forgot-password',
        '/reset-password',
      ].some((prefix) => path.startsWith(prefix)),
  },
])

const isActive = (tab) => tab.match(route.path)
</script>

<template>
  <nav
    v-if="route.name !== 'product-detail'"
    class="hidden max-md:fixed max-md:inset-x-3 max-md:bottom-[calc(0.75rem+env(safe-area-inset-bottom))] max-md:z-15 max-md:mx-auto max-md:grid max-md:max-w-lg max-md:grid-cols-5 max-md:items-stretch max-md:gap-0.5 max-md:rounded-full max-md:border max-md:border-white/70 max-md:bg-white/65 max-md:p-1.5 max-md:shadow-[0_14px_34px_-8px_rgba(17,17,17,0.22),0_2px_10px_rgba(17,17,17,0.08),inset_0_1px_1.5px_rgba(255,255,255,0.92),inset_0_-1px_1px_rgba(17,17,17,0.06)] max-md:backdrop-blur-2xl max-md:backdrop-saturate-180"
    :aria-label="t('nav.more')"
  >
    <RouterLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="tab.to"
      :class="isActive(tab) ? linkActiveClass : linkClass"
      :aria-current="isActive(tab) ? 'page' : undefined"
    >
      <StoreIcon
        :name="
          { home: 'home', products: 'bag', promotions: 'tag', orders: 'package', profile: 'user' }[
            tab.key
          ]
        "
        class="size-6 p-0.5"
      />
      <span class="truncate">{{ tab.name }}</span>
    </RouterLink>
  </nav>
</template>
