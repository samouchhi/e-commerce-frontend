<script setup>
import { onMounted, ref } from 'vue'
import ProductCatalogue from '../components/product/ProductCatalogue.vue'
import ProductGridSkeleton from '../components/product/ProductGridSkeleton.vue'
import { Button } from '../components/ui/button'
import { Alert, AlertTitle } from '../components/ui/feedback'
import { getCategories } from '../services/categoryService'
import { getProducts } from '../services/productService'
import { t } from '../services/i18n'

const products = ref([])
const categories = ref([])
const loading = ref(true)
const error = ref('')

const loadProducts = async () => {
  loading.value = true
  error.value = ''
  try {
    ;[products.value, categories.value] = await Promise.all([getProducts(), getCategories()])
  } catch {
    error.value = t('home.loadError')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  window.scrollTo(0, 0)
  loadProducts()
})
</script>

<template>
  <main
    id="main-content"
    tabindex="-1"
    class="store-container pb-16 pt-6"
    :aria-busy="loading"
  >
    <template v-if="loading">
      <h1 class="!mx-auto !mt-0 !mb-4 text-center">{{ t('products.title') }}</h1>
      <ProductGridSkeleton class="mt-6" />
    </template>
    <template v-else-if="error">
      <h1 class="!mx-auto !mt-0 !mb-4 text-center">{{ t('products.title') }}</h1>
      <Alert class="mt-6 border-danger-line bg-danger-soft"
        ><AlertTitle>{{ error }}</AlertTitle
        ><Button variant="outline" class="mt-4" @click="loadProducts">{{
          t('productDetail.retry')
        }}</Button></Alert
      >
    </template>
    <ProductCatalogue
      v-else
      :products="products"
      :categories="categories"
      :title="t('products.title')"
    />
  </main>
</template>
