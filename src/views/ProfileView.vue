<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import StoreIcon from '../components/icons/StoreIcon.vue'
import { Card, CardContent, CardHeader } from '../components/ui/card'
import { getUser, logout } from '../services/authService'
import { t } from '../services/i18n'

const router = useRouter()
const user = ref(getUser())
const signingOut = ref(false)

const userName = computed(() => user.value?.name || user.value?.email || t('profile.account'))
const userEmail = computed(() =>
  user.value?.name && user.value?.email ? user.value.email : '',
)

const syncUser = () => {
  user.value = getUser()
}

const signOut = async () => {
  if (signingOut.value) return
  signingOut.value = true
  try {
    await logout()
    await router.push('/')
  } finally {
    signingOut.value = false
  }
}

onMounted(() => {
  window.addEventListener('auth-updated', syncUser)
})

onUnmounted(() => {
  window.removeEventListener('auth-updated', syncUser)
})
</script>

<template>
  <main id="main-content" tabindex="-1" class="store-auth-page">
    <Card as="section" class="store-auth-card" aria-labelledby="profile-title">
      <CardHeader class="items-center text-center">
        <span
          class="mb-2 flex size-16 items-center justify-center rounded-full bg-accent-soft text-ink"
          aria-hidden="true"
        >
          <StoreIcon name="user" class="size-7" />
        </span>
        <p class="m-0 text-xs font-medium text-muted">{{ t('profile.signedInAs') }}</p>
        <h1 id="profile-title" class="m-0 mt-1 max-w-full truncate text-xl font-bold text-ink">
          {{ userName }}
        </h1>
        <p v-if="userEmail" class="m-0 mt-0.5 max-w-full truncate text-xs text-muted">
          {{ userEmail }}
        </p>
      </CardHeader>
      <CardContent>
        <nav class="grid gap-2" :aria-label="t('profile.menu')">
          <RouterLink
            to="/orders"
            class="flex min-h-12 items-center gap-3 rounded-full border border-line/80 bg-white/75 px-4 text-sm font-semibold text-ink no-underline transition-colors hover:bg-accent-soft"
          >
            <StoreIcon name="package" class="size-4 text-muted" />
            <span class="flex-1">{{ t('nav.orders') }}</span>
            <StoreIcon name="chevron" class="size-4 text-muted" />
          </RouterLink>
          <RouterLink
            to="/addresses"
            class="flex min-h-12 items-center gap-3 rounded-full border border-line/80 bg-white/75 px-4 text-sm font-semibold text-ink no-underline transition-colors hover:bg-accent-soft"
          >
            <StoreIcon name="pin" class="size-4 text-muted" />
            <span class="flex-1">{{ t('checkout.address') }}</span>
            <StoreIcon name="chevron" class="size-4 text-muted" />
          </RouterLink>
          <RouterLink
            to="/change-password"
            class="flex min-h-12 items-center gap-3 rounded-full border border-line/80 bg-white/75 px-4 text-sm font-semibold text-ink no-underline transition-colors hover:bg-accent-soft"
          >
            <StoreIcon name="lock" class="size-4 text-muted" />
            <span class="flex-1">{{ t('changePassword.title') }}</span>
            <StoreIcon name="chevron" class="size-4 text-muted" />
          </RouterLink>
          <button
            type="button"
            :disabled="signingOut"
            class="mt-2 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-danger-line bg-danger-soft/70 px-4 text-sm font-semibold text-danger-strong transition-colors hover:bg-danger-soft disabled:opacity-60"
            @click="signOut"
          >
            <StoreIcon name="logout" class="size-4" />
            {{ t('profile.logOut') }}
          </button>
        </nav>
      </CardContent>
    </Card>
  </main>
</template>
