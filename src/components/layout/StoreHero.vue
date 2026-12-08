<script setup>
import { ref, watch } from 'vue'
import { assetUrl } from '../../services/api'

const props = defineProps({
  image: String,
  alt: { type: String, default: '' },
  fullWidth: Boolean,
  priority: Boolean,
})
const emit = defineEmits(['image-error'])
const failed = ref(false)
const handleImageError = () => {
  failed.value = true
  emit('image-error')
}
watch(
  () => props.image,
  () => {
    failed.value = false
  },
)
</script>

<template>
  <section
    v-if="image && !failed"
    class="store-banner overflow-hidden bg-accent-soft"
    :class="fullWidth ? 'w-full' : 'rounded-xl'"
  >
    <img
      :src="assetUrl(image)"
      :alt="alt"
      width="1920"
      height="1080"
      :loading="priority ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : 'low'"
      :decoding="priority ? 'sync' : 'async'"
      class="block h-auto w-full"
      :class="fullWidth ? 'object-cover' : 'object-contain'"
      @error="handleImageError"
    />
  </section>
</template>
