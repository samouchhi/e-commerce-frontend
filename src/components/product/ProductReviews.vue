<script setup>
import { onMounted, ref } from 'vue'
import { Button } from '../ui/button'
import api, { assetUrl } from '../../services/api'
import { t } from '../../services/i18n'

const props = defineProps({
  productId: { type: [Number, String], required: true },
})
const endpoint = '/api/products/' + props.productId + '/reviews'
const reviews = ref([])
const page = ref(0)
const lastPage = ref(1)
const loading = ref(false)
const listError = ref(false)
async function loadPage(number = page.value + 1) {
  if (loading.value) return
  loading.value = true
  listError.value = false
  try {
    const result = await api.request(endpoint + '?page=' + number)
    const entries = number === 1 ? result.data : [...reviews.value, ...result.data]
    reviews.value = [...new Map(entries.map((review) => [review.id, review])).values()]
    page.value = result.meta.current_page
    lastPage.value = result.meta.last_page
  } catch {
    listError.value = true
  } finally {
    loading.value = false
  }
}

onMounted(() => loadPage())
</script>

<template>
  <section class="mt-12 border-t border-line pt-7 sm:mt-16" aria-labelledby="reviews-title">
    <h2 id="reviews-title" class="mb-5 text-lg font-semibold">{{ t('reviews.title') }}</h2>
    <div class="min-w-0">
      <ul class="divide-y divide-line">
        <li v-for="review in reviews" :key="review.id" class="pb-5 [&+li]:pt-5">
          <p class="font-semibold">{{ review.customer_name || t('reviews.buyer') }}</p>
          <p class="text-accent">
            <span aria-hidden="true"
              >{{ '★'.repeat(review.rating) }}{{ '☆'.repeat(5 - review.rating) }}</span
            ><span class="sr-only">{{ review.rating }} / 5</span>
          </p>
          <p class="mt-2 whitespace-pre-line break-words">{{ review.description }}</p>
          <a
            v-if="review.image_url"
            :href="assetUrl(review.image_url)"
            target="_blank"
            rel="noopener"
          >
            <img
              :src="assetUrl(review.image_url)"
              :alt="t('reviews.photo')"
              class="mt-3 size-24 rounded-md object-cover"
              loading="lazy"
            />
          </a>
          <blockquote v-if="review.reply" class="mt-4 border-l-2 border-line pl-4 text-sm">
            <strong>{{ t('reviews.reply') }}</strong>
            <p class="mt-1 whitespace-pre-line break-words">{{ review.reply }}</p>
          </blockquote>
        </li>
      </ul>
      <p v-if="loading" role="status">{{ t('reviews.loading') }}</p>
      <p v-else-if="listError" role="alert">{{ t('reviews.loadError') }}</p>
      <p v-else-if="!reviews.length" class="text-muted">{{ t('reviews.empty') }}</p>
      <Button
        v-if="!loading && (listError || page < lastPage)"
        variant="outline"
        @click="loadPage()"
      >
        {{ listError ? t('productDetail.retry') : t('reviews.more') }}
      </Button>
    </div>
  </section>
</template>
