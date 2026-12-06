export const animateFlyToCart = (sourceEl, imageUrl = '') => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  const targetEl = document.querySelector('[aria-controls="bag-drawer"]')
  if (!sourceEl || !targetEl) return

  const start = sourceEl.getBoundingClientRect()
  const end = targetEl.getBoundingClientRect()
  const size = 36

  const startX = start.left + start.width / 2 - size / 2
  const startY = start.top + start.height / 2 - size / 2
  const endX = end.left + end.width / 2 - size / 2
  const endY = end.top + end.height / 2 - size / 2
  const midX = (startX + endX) / 2
  const midY = Math.min(startY, endY) - 64

  const flyer = document.createElement('div')
  flyer.setAttribute('aria-hidden', 'true')
  Object.assign(flyer.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '9999px',
    overflow: 'hidden',
    pointerEvents: 'none',
    zIndex: '60',
    backgroundColor: 'var(--color-sale, #dc2626)',
    border: '2px solid var(--color-sale, #dc2626)',
    boxShadow: '0 8px 20px rgba(220, 38, 38, 0.35)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    willChange: 'transform, opacity',
  })

  if (imageUrl) {
    const img = document.createElement('img')
    img.src = imageUrl
    img.alt = ''
    Object.assign(img.style, {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      backgroundColor: '#ffffff',
    })
    flyer.appendChild(img)
  } else {
    flyer.textContent = '+'
    Object.assign(flyer.style, {
      color: '#ffffff',
      fontWeight: '700',
      fontSize: '18px',
      lineHeight: '1',
    })
  }

  document.body.appendChild(flyer)

  const animation = flyer.animate(
    [
      { transform: `translate3d(${startX}px, ${startY}px, 0) scale(1)`, opacity: 1 },
      { transform: `translate3d(${midX}px, ${midY}px, 0) scale(0.88)`, opacity: 0.95, offset: 0.5 },
      { transform: `translate3d(${endX}px, ${endY}px, 0) scale(0.3)`, opacity: 0.25 },
    ],
    { duration: 850, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)', fill: 'forwards' },
  )

  animation.onfinish = () => {
    flyer.remove()
    targetEl.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.22)' },
        { transform: 'scale(0.95)' },
        { transform: 'scale(1)' },
      ],
      { duration: 340, easing: 'ease-out' },
    )
  }
  animation.oncancel = () => flyer.remove()
}
