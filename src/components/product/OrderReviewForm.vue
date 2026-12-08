<script setup>
import { ref } from 'vue'
import { Button } from '../ui/button'
import api from '../../services/api'
import { invalidateProductReviews } from '../../services/productService'
import { t } from '../../services/i18n'

const props = defineProps({ productId: { type: [Number, String], required: true } })
const emit = defineEmits(['reviewed'])
const endpoint = '/api/products/' + props.productId + '/reviews'
const rating = ref(null)
const description = ref('')
const photo = ref(null)
const sending = ref(false)
const error = ref('')

async function submit() {
  if (sending.value) return
  error.value = ''
  const file = photo.value.files[0]
  if (
    file &&
    (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)
  ) {
    error.value = t('reviews.photoLimit')
    return
  }
  const body = new FormData()
  body.append('rating', rating.value)
  body.append('description', description.value.trim())
  if (file) body.append('image', file)
  sending.value = true
  try {
    await api.request(endpoint, { method: 'POST', body })
    invalidateProductReviews(props.productId)
    emit('reviewed', props.productId)
  } catch (exception) {
    if (exception.status === 409) emit('reviewed', props.productId)
    else if (exception.status === 403) error.value = t('reviews.buyerOnly')
    else if (exception.status === 401) error.value = t('profile.signInToOrders')
    else
      error.value =
        Object.values(exception.details?.errors || {})
          .flat()
          .join(' ') || t('reviews.submitError')
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <form class="grid min-w-0 gap-4" @submit.prevent="submit">
    <fieldset>
      <legend class="text-sm">{{ t('reviews.rating') }}</legend>
      <div class="flex">
        <label v-for="n in 5" :key="n" class="cursor-pointer">
          <input
            v-model="rating"
            class="peer sr-only"
            type="radio"
            name="rating"
            :value="n"
            required
            :aria-label="n + ' / 5'"
          />
          <span
            aria-hidden="true"
            class="inline-grid size-10 place-items-center rounded text-2xl text-accent peer-focus-visible:ring-2"
            >{{ rating >= n ? '★' : '☆' }}</span
          >
        </label>
      </div>
    </fieldset>
    <label class="grid gap-1 text-sm"
      >{{ t('reviews.description') }}
      <textarea
        v-model="description"
        required
        maxlength="3000"
        rows="4"
        class="rounded-md border border-line p-3"
      />
    </label>
    <label class="grid gap-1 text-sm"
      >{{ t('reviews.photoOptional') }}
      <input
        ref="photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        class="max-w-full file:mr-2 file:rounded file:border file:border-line file:px-3 file:py-2"
      />
      <span class="text-muted">{{ t('reviews.photoLimit') }}</span>
    </label>
    <p v-if="error" role="alert" class="text-sm text-danger">{{ error }}</p>
    <Button
      type="submit"
      class="justify-self-start"
      :disabled="sending || !description.trim() || !rating"
      >{{ t(sending ? 'reviews.sending' : 'reviews.submit') }}</Button
    >
  </form>
</template>
