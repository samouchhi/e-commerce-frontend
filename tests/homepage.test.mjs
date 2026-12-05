import assert from 'node:assert/strict'
import test from 'node:test'
import { selectHomepageReviews, selectHomepageShowcase } from '../src/utils/homepage.js'

const makeProduct = (id, { bestSeller = false, price = 20, discountedPrice = 20, stock = 5 } = {}) => ({
  id,
  name: `Product ${id}`,
  is_best_seller: bestSeller,
  variants: [{ id: id * 10, is_active: true, price, discounted_price: discountedPrice, stock_qty: stock }],
})

test('selectHomepageShowcase caps categories, best sellers, promotions, and review candidates with overlap allowed', () => {
  const categories = [1, 2, 3, 4, 5].map((id) => ({ id, name: `Category ${id}` }))
  const products = [
    makeProduct(1, { bestSeller: true, price: 30, discountedPrice: 25 }),
    makeProduct(2, { bestSeller: true }),
    makeProduct(3, { bestSeller: true, price: 40, discountedPrice: 30 }),
    makeProduct(4, { bestSeller: true }),
    makeProduct(5, { bestSeller: true }),
    makeProduct(6, { bestSeller: true }),
    makeProduct(7, { bestSeller: true }),
    makeProduct(8, { price: 50, discountedPrice: 40 }),
    makeProduct(9, { price: 60, discountedPrice: 45 }),
    makeProduct(10, { price: 70, discountedPrice: 55 }),
  ]

  const result = selectHomepageShowcase(products, categories)

  assert.deepEqual(
    result.categories.map((c) => c.id),
    [1, 2, 3, 4],
  )
  assert.deepEqual(
    result.bestSellers.map((p) => p.id),
    [1, 2, 3, 4],
  )
  assert.equal(result.isBestSellerFallback, false)
  assert.deepEqual(
    result.promotions.map((p) => p.id),
    [1, 3, 8, 9],
  )
  assert.deepEqual(
    result.reviewCandidates.map((p) => p.id),
    [1, 2, 3, 4, 5, 6],
  )
})

test('selectHomepageShowcase falls back to in-stock products when no best sellers are flagged', () => {
  const products = [
    makeProduct(1, { stock: 0 }),
    makeProduct(2, { stock: 3 }),
    makeProduct(3, { stock: 2 }),
    makeProduct(4, { stock: 1 }),
    makeProduct(5, { stock: 4 }),
    makeProduct(6, { stock: 5 }),
    makeProduct(7, { stock: 2 }),
  ]

  const result = selectHomepageShowcase(products, [])

  assert.equal(result.isBestSellerFallback, true)
  assert.deepEqual(
    result.bestSellers.map((p) => p.id),
    [2, 3, 4, 5],
  )
  assert.deepEqual(
    result.reviewCandidates.map((p) => p.id),
    [1, 2, 3, 4, 5, 6],
  )
})

test('selectHomepageReviews prefers 4-5 star reviews with text, max one per product, capped at 3', () => {
  const p1 = makeProduct(1)
  const p2 = makeProduct(2)
  const p3 = makeProduct(3)
  const p4 = makeProduct(4)

  const batches = [
    {
      product: p1,
      reviews: [
        { id: 101, rating: 5, description: '   ', customer_name: 'Blank' },
        { id: 102, rating: 6, description: 'Invalid rating', customer_name: 'Bad' },
        { id: 103, rating: 3, description: 'Okay jar', customer_name: 'Three' },
        { id: 104, rating: 5, description: 'Pure and delicious', customer_name: 'Sokha' },
        { id: 105, rating: 5, description: 'Second great review for p1', customer_name: 'Dara' },
      ],
    },
    {
      product: p2,
      reviews: [{ id: 201, rating: 4, description: 'Great gift box', customer_name: 'Nita' }],
    },
    {
      product: p3,
      reviews: [{ id: 301, rating: 5, description: 'Fast KHQR checkout', customer_name: 'Vanna' }],
    },
    {
      product: p4,
      reviews: [{ id: 401, rating: 5, description: 'Should be trimmed by limit', customer_name: 'Pich' }],
    },
  ]

  const selected = selectHomepageReviews(batches)

  assert.deepEqual(
    selected.map((r) => ({ id: r.id, productId: r.product.id })),
    [
      { id: 104, productId: 1 },
      { id: 201, productId: 2 },
      { id: 301, productId: 3 },
    ],
  )
})

test('selectHomepageReviews fills remaining slots with lower-rated valid reviews and returns empty when none qualify', () => {
  const p1 = makeProduct(1)
  const p2 = makeProduct(2)

  const selected = selectHomepageReviews([
    { product: p1, reviews: [{ id: 11, rating: 3, description: 'Decent quality' }] },
    { product: p2, reviews: [{ id: 21, rating: 5, description: 'Loved the gift box' }] },
  ])

  assert.deepEqual(
    selected.map((r) => ({ id: r.id, productId: r.product.id })),
    [
      { id: 21, productId: 2 },
      { id: 11, productId: 1 },
    ],
  )

  assert.deepEqual(
    selectHomepageReviews([{ product: p1, reviews: [{ id: 99, rating: 5, description: '' }] }]),
    [],
  )
})
