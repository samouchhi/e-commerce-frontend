<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import CountryFlag from '../components/icons/CountryFlag.vue'
import StoreIcon from '../components/icons/StoreIcon.vue'
import { Button } from '../components/ui/button'
import { Alert, AlertTitle, Empty, EmptyTitle, Skeleton } from '../components/ui/feedback'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../components/ui/alert-dialog'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '../components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput, Textarea } from '../components/ui/input'
import { createAddress, deleteAddress, getAddresses, updateAddress } from '../services/addressService'
import { clearSession } from '../services/authService'
import { t } from '../services/i18n'
import { validationMessage as apiError } from '../utils/apiErrors'
import { normalizeCambodianPhone } from '../utils/cambodianPhone'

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

const router = useRouter()
const addresses = ref([])
const isLoading = ref(true)
const errorMessage = ref('')

const addressToDelete = ref(null)
const isDeleting = ref(false)
const deleteError = ref('')

const addDialogOpen = ref(false)
const editingAddress = ref(null)
const isSaving = ref(false)
const saveError = ref('')
const fieldErrors = ref({})
const form = ref({ phone: '', city: '', address: '', note: '' })

const provinceOpen = ref(false)
const provinceQuery = ref('')
const filteredProvinces = computed(() => {
  const query = provinceQuery.value.trim().toLowerCase()
  if (!query) return cambodiaProvinces
  return cambodiaProvinces.filter((province) => province.toLowerCase().includes(query))
})

const addressFields = ['phone', 'city', 'address', 'note']

const clearFieldError = (field) => {
  delete fieldErrors.value[field]
}

const selectProvince = (province) => {
  form.value.city = province
  clearFieldError('city')
  provinceQuery.value = ''
  provinceOpen.value = false
}

const normalizeAddressPhone = (value) => {
  const direct = normalizeCambodianPhone(value)
  if (direct) return direct
  const trimmed = String(value ?? '').trim()
  return /^[1-9]/.test(trimmed) ? normalizeCambodianPhone(`+855${trimmed}`) : null
}

const resetForm = () => {
  form.value = { phone: '', city: '', address: '', note: '' }
  editingAddress.value = null
  provinceOpen.value = false
  provinceQuery.value = ''
  fieldErrors.value = {}
  saveError.value = ''
}

const openAddDialog = async () => {
  resetForm()
  addDialogOpen.value = true
  await nextTick()
  document.getElementById('address-phone')?.focus()
}

const openEditDialog = async (address) => {
  resetForm()
  editingAddress.value = address
  form.value = {
    phone: address.phone || '',
    city: address.city || '',
    address: address.address || '',
    note: address.note || '',
  }
  addDialogOpen.value = true
  await nextTick()
  document.getElementById('address-phone')?.focus()
}

const handleAddDialogChange = (open) => {
  if (!open && !isSaving.value) {
    addDialogOpen.value = false
    editingAddress.value = null
    provinceOpen.value = false
    provinceQuery.value = ''
    saveError.value = ''
    fieldErrors.value = {}
  }
}

const validateForm = () => {
  const errors = {}
  for (const field of addressFields) {
    const value = form.value[field].trim()
    const limit = field === 'note' ? 1000 : field === 'phone' ? 30 : 255
    if (field !== 'note' && !value) {
      errors[field] = t(`checkout.invalid${field[0].toUpperCase()}${field.slice(1)}`)
    } else if (value.length > limit) {
      errors[field] = t('checkout.fieldTooLong').replace('{limit}', limit)
    }
  }
  if (form.value.phone && !normalizeAddressPhone(form.value.phone)) {
    errors.phone = t('checkout.invalidPhone')
  }
  fieldErrors.value = errors
  return !Object.keys(errors).length
}

const submitNewAddress = async () => {
  if (isSaving.value) return
  saveError.value = ''
  if (!validateForm()) {
    const firstErrorField = addressFields.find((field) => fieldErrors.value[field])
    if (firstErrorField) {
      await nextTick()
      document.getElementById(`address-${firstErrorField}`)?.focus()
    }
    return
  }

  isSaving.value = true
  try {
    const normalizedPhone = normalizeAddressPhone(form.value.phone)
    const payload = {
      name: normalizedPhone,
      phone: normalizedPhone,
      city: form.value.city.trim(),
      address: form.value.address.trim(),
      note: form.value.note.trim() || null,
    }
    if (editingAddress.value) {
      await updateAddress(editingAddress.value.id, payload)
    } else {
      await createAddress(payload)
    }
    addresses.value = await getAddresses()
    addDialogOpen.value = false
    resetForm()
  } catch (error) {
    saveError.value = apiError(error, t('checkout.saveAddressError'))
  } finally {
    isSaving.value = false
  }
}

const loadAddresses = async () => {
  isLoading.value = true
  errorMessage.value = ''
  try {
    addresses.value = await getAddresses()
  } catch (error) {
    if (error?.status === 401) {
      clearSession()
      router.replace({ name: 'login', query: { redirect: '/addresses' } })
      return
    }
    errorMessage.value = t('checkout.addressLoadError')
  } finally {
    isLoading.value = false
  }
}

const requestDelete = (address) => {
  addressToDelete.value = address
  deleteError.value = ''
}

const closeDeleteDialog = (open) => {
  if (!open && !isDeleting.value) {
    addressToDelete.value = null
    deleteError.value = ''
  }
}

const confirmDelete = async () => {
  if (!addressToDelete.value || isDeleting.value) return
  const id = addressToDelete.value.id
  isDeleting.value = true
  deleteError.value = ''
  try {
    await deleteAddress(id)
    addresses.value = addresses.value.filter((item) => item.id !== id)
    addressToDelete.value = null
  } catch (error) {
    deleteError.value = apiError(error, t('checkout.deleteAddressError'))
  } finally {
    isDeleting.value = false
  }
}

onMounted(loadAddresses)
</script>

<template>
  <main
    id="main-content"
    tabindex="-1"
    class="mx-auto w-full min-w-0 max-w-[760px] px-5 py-8 pb-28 sm:px-8 sm:py-12 md:pb-16"
  >
    <header class="relative mb-6 flex min-h-11 items-center justify-center sm:mb-8">
      <Button
        as-child
        variant="outline"
        size="icon"
        class="absolute left-0 size-10 rounded-full"
        :title="t('nav.profile')"
      >
        <RouterLink to="/profile" :aria-label="t('nav.profile')">
          <StoreIcon name="back" class="size-5" />
        </RouterLink>
      </Button>
      <h1 class="!m-0 text-center">
        {{ t('checkout.address') }}
        <span
          v-if="!isLoading && !errorMessage"
          class="text-lg font-medium text-muted tabular-nums sm:text-xl"
          >({{ addresses.length }})</span
        >
      </h1>
      <Button
        v-if="!isLoading && !errorMessage"
        type="button"
        size="icon"
        class="absolute right-0 size-10 min-h-0 rounded-full sm:w-auto sm:gap-1.5 sm:px-4"
        :aria-label="t('checkout.addAddress')"
        :title="t('checkout.addAddress')"
        @click="openAddDialog"
      >
        <StoreIcon name="plus" class="size-4" />
        <span class="hidden sm:inline">{{ t('checkout.addAddress') }}</span>
      </Button>
    </header>

    <div
      v-if="isLoading"
      class="grid gap-3"
      role="status"
      aria-busy="true"
      :aria-label="t('checkout.loadingAddresses')"
    >
      <div
        v-for="placeholder in 2"
        :key="placeholder"
        class="grid gap-2.5 rounded-2xl border border-line bg-paper p-5"
      >
        <Skeleton class="h-5 w-36" />
        <Skeleton class="h-4 w-28" />
        <Skeleton class="h-4 w-full max-w-sm" />
      </div>
    </div>

    <Alert
      v-else-if="errorMessage"
      class="flex flex-wrap items-center justify-between gap-4 border-danger-line bg-danger-soft"
    >
      <AlertTitle>{{ errorMessage }}</AlertTitle>
      <Button variant="outline" class="min-h-11 gap-2 rounded-full" @click="loadAddresses">
        <StoreIcon name="refresh" class="size-4" />
        {{ t('orders.tryAgain') }}
      </Button>
    </Alert>

    <Empty v-else-if="!addresses.length" class="min-h-64 gap-4 rounded-2xl border-solid px-4">
      <span class="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-muted">
        <StoreIcon name="pin" class="size-7" />
      </span>
      <EmptyTitle class="text-base sm:text-lg">{{ t('checkout.noSavedAddresses') }}</EmptyTitle>
      <Button type="button" class="min-h-11 gap-2 rounded-full px-5" @click="openAddDialog">
        <StoreIcon name="plus" class="size-4" />
        {{ t('checkout.addAddress') }}
      </Button>
    </Empty>

    <ul v-else class="m-0 grid list-none gap-3 p-0">
      <li
        v-for="address in addresses"
        :key="address.id"
        class="flex items-start justify-between gap-4 rounded-2xl border border-line bg-paper p-5 shadow-[0_6px_24px_rgba(17,17,17,0.04)]"
      >
        <div class="grid min-w-0 gap-1">
          <strong class="text-base font-semibold text-ink wrap-anywhere">
            {{ address.name || address.phone }}
          </strong>
          <p v-if="address.phone && address.phone !== address.name" class="m-0 text-xs font-medium text-muted tabular-nums">
            {{ address.phone }}
          </p>
          <p class="m-0 mt-1 text-sm leading-relaxed text-ink wrap-anywhere">
            {{ [address.address, address.city].filter(Boolean).join(', ') }}
          </p>
          <p v-if="address.note" class="m-0 text-xs text-muted wrap-anywhere">
            {{ address.note }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            class="size-10 min-h-0 rounded-full"
            :aria-label="t('checkout.editAddress')"
            :title="t('checkout.editAddress')"
            @click="openEditDialog(address)"
          >
            <StoreIcon name="edit" class="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            class="size-10 min-h-0 rounded-full border-danger-line text-danger-strong hover:bg-danger-soft"
            :aria-label="t('checkout.deleteAddress')"
            :title="t('checkout.deleteAddress')"
            @click="requestDelete(address)"
          >
            <StoreIcon name="trash" class="size-4" />
          </Button>
        </div>
      </li>
    </ul>

    <Dialog :open="addDialogOpen" @update:open="handleAddDialogChange">
      <DialogContent
        class="!rounded-[2rem] !border !border-white/75 !bg-white/85 backdrop-blur-2xl backdrop-saturate-180 shadow-[0_18px_50px_rgba(17,17,17,0.14),inset_0_1px_0_rgba(255,255,255,0.9)]"
      >
        <div class="flex items-start justify-between gap-4">
          <div class="grid gap-1">
            <DialogTitle class="m-0 text-xl font-semibold tracking-tight text-ink">
              {{ editingAddress ? t('checkout.editAddress') : t('checkout.addAddress') }}
            </DialogTitle>
            <DialogDescription class="m-0 text-sm text-muted">
              {{ t('checkout.deliveryAddress') }}
            </DialogDescription>
          </div>
          <DialogClose as-child>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="size-9 shrink-0 rounded-full"
              :disabled="isSaving"
              :aria-label="t('checkout.cancel')"
            >
              <StoreIcon name="close" class="size-4" />
            </Button>
          </DialogClose>
        </div>

        <form class="grid gap-4" novalidate @submit.prevent="submitNewAddress">
          <FieldGroup class="gap-4">
            <Field :data-invalid="Boolean(fieldErrors.phone)">
              <FieldLabel for="address-phone">
                <StoreIcon name="phone" />
                {{ t('checkout.phone') }} <span class="text-danger-strong">*</span>
              </FieldLabel>
              <InputGroup
                class="rounded-full border border-line bg-paper transition-colors focus-within:border-ink"
                :class="fieldErrors.phone && 'border-danger-line bg-danger-soft'"
                :aria-invalid="Boolean(fieldErrors.phone)"
              >
                <InputGroupAddon class="flex items-center gap-1.5 pl-3.5 pr-1 text-sm font-semibold text-ink">
                  <CountryFlag country="kh" class="h-4 w-auto shrink-0 rounded-[2px]" />
                  <span>+855</span>
                  <span class="ml-1 h-5 w-px bg-line" aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  id="address-phone"
                  v-model="form.phone"
                  type="tel"
                  inputmode="tel"
                  autocomplete="tel"
                  maxlength="30"
                  :placeholder="t('checkout.phoneExample')"
                  :aria-invalid="Boolean(fieldErrors.phone)"
                  @input="clearFieldError('phone')"
                />
              </InputGroup>
              <FieldError v-if="fieldErrors.phone">{{ fieldErrors.phone }}</FieldError>
            </Field>

            <Field :data-invalid="Boolean(fieldErrors.city)">
              <FieldLabel for="address-city">
                <StoreIcon name="pin" />
                {{ t('checkout.cityProvince') }} <span class="text-danger-strong">*</span>
              </FieldLabel>
              <PopoverRoot
                v-model:open="provinceOpen"
                @update:open="!$event && (provinceQuery = '')"
              >
                <PopoverTrigger as-child>
                  <button
                    id="address-city"
                    type="button"
                    :disabled="isSaving"
                    :aria-invalid="Boolean(fieldErrors.city)"
                    class="scroll-mt-28 flex min-h-12 w-full cursor-pointer items-center justify-between gap-2.5 rounded-full border px-4 py-3 text-left text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
                    :class="[
                      fieldErrors.city
                        ? 'border-danger-line bg-danger-soft'
                        : 'border-line bg-paper hover:border-ink/40',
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
              <FieldError v-if="fieldErrors.city">{{ fieldErrors.city }}</FieldError>
            </Field>

            <Field :data-invalid="Boolean(fieldErrors.address)">
              <FieldLabel for="address-address">
                <StoreIcon name="home" />
                {{ t('checkout.address') }} <span class="text-danger-strong">*</span>
              </FieldLabel>
              <InputGroup
                class="rounded-full border border-line bg-paper transition-colors focus-within:border-ink"
                :class="fieldErrors.address && 'border-danger-line bg-danger-soft'"
                :aria-invalid="Boolean(fieldErrors.address)"
              >
                <InputGroupInput
                  id="address-address"
                  v-model="form.address"
                  type="text"
                  autocomplete="street-address"
                  class="px-4"
                  :placeholder="t('checkout.addressPlaceholder')"
                  :aria-invalid="Boolean(fieldErrors.address)"
                  @input="clearFieldError('address')"
                />
              </InputGroup>
              <FieldError v-if="fieldErrors.address">{{ fieldErrors.address }}</FieldError>
            </Field>

            <Field :data-invalid="Boolean(fieldErrors.note)">
              <FieldLabel for="address-note">
                <StoreIcon name="list" />
                {{ t('checkout.deliveryNote') }}
                <span class="font-normal text-muted">({{ t('checkout.optional') }})</span>
              </FieldLabel>
              <Textarea
                id="address-note"
                v-model="form.note"
                rows="2"
                class="rounded-2xl border border-line bg-paper focus-visible:border-ink"
                :class="fieldErrors.note && 'border-danger-line bg-danger-soft'"
                :placeholder="t('checkout.notePlaceholder')"
                :aria-invalid="Boolean(fieldErrors.note)"
                @input="clearFieldError('note')"
              />
              <FieldError v-if="fieldErrors.note">{{ fieldErrors.note }}</FieldError>
            </Field>
          </FieldGroup>

          <p v-if="saveError" role="alert" class="m-0 text-sm text-danger-strong">
            {{ saveError }}
          </p>

          <div class="mt-1 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              class="min-h-11 rounded-full px-5"
              :disabled="isSaving"
              @click="handleAddDialogChange(false)"
            >
              {{ t('checkout.cancel') }}
            </Button>
            <Button type="submit" class="min-h-11 rounded-full px-5" :disabled="isSaving">
              {{ isSaving ? t('checkout.savingAddress') : t('checkout.saveAddress') }}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>

    <AlertDialog :open="Boolean(addressToDelete)" @update:open="closeDeleteDialog">
      <AlertDialogContent>
        <AlertDialogTitle>{{ t('checkout.deleteAddressTitle') }}</AlertDialogTitle>
        <AlertDialogDescription>{{ t('checkout.deleteAddressDescription') }}</AlertDialogDescription>
        <p v-if="deleteError" role="alert" class="m-0 text-sm text-danger-strong">
          {{ deleteError }}
        </p>
        <div class="mt-2 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel as-child>
            <Button type="button" variant="outline" class="rounded-full" :disabled="isDeleting">
              {{ t('checkout.cancel') }}
            </Button>
          </AlertDialogCancel>
          <Button
            type="button"
            class="rounded-full bg-danger text-white hover:bg-danger-strong"
            :disabled="isDeleting"
            @click="confirmDelete"
          >
            {{ isDeleting ? t('checkout.deletingAddress') : t('cart.yesRemove') }}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
