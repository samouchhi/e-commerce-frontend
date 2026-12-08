<script setup>
defineProps({
  country: {
    type: String,
    required: true,
  },
})
</script>

<template>
  <span class="inline-block w-[1.9rem] overflow-hidden border border-black/10" aria-hidden="true">
    <svg
      v-if="country === 'kh'"
      class="block h-full w-full"
      viewBox="0 0 30 20"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="30" height="20" fill="#032ea1" />
      <rect y="5" width="30" height="10" fill="#e00025" />
      <path
        fill="#fff"
        d="M15 6.8l.9 2.2h1.2l.5 1.4h1.3v.9h.8v1.9h-9.4v-1.9h.8v-.9h1.3l.5-1.4h1.2z"
      />
    </svg>
    <svg
      v-else
      class="block h-full w-full"
      viewBox="0 0 30 20"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="30" height="20" fill="#fff" />
      <g fill="#b22234">
        <rect y="0" width="30" height="1.54" />
        <rect y="3.08" width="30" height="1.54" />
        <rect y="6.15" width="30" height="1.54" />
        <rect y="9.23" width="30" height="1.54" />
        <rect y="12.31" width="30" height="1.54" />
        <rect y="15.38" width="30" height="1.54" />
        <rect y="18.46" width="30" height="1.54" />
      </g>
      <rect width="12.5" height="10.77" fill="#3c3b6e" />
      <g fill="#fff">
        <circle cx="2.1" cy="2" r="0.6" />
        <circle cx="4.8" cy="2" r="0.6" />
        <circle cx="7.5" cy="2" r="0.6" />
        <circle cx="10.2" cy="2" r="0.6" />
        <circle cx="3.45" cy="3.8" r="0.6" />
        <circle cx="6.15" cy="3.8" r="0.6" />
        <circle cx="8.85" cy="3.8" r="0.6" />
        <circle cx="2.1" cy="5.6" r="0.6" />
        <circle cx="4.8" cy="5.6" r="0.6" />
        <circle cx="7.5" cy="5.6" r="0.6" />
        <circle cx="10.2" cy="5.6" r="0.6" />
        <circle cx="3.45" cy="7.4" r="0.6" />
        <circle cx="6.15" cy="7.4" r="0.6" />
        <circle cx="8.85" cy="7.4" r="0.6" />
        <circle cx="2.1" cy="9.1" r="0.6" />
        <circle cx="4.8" cy="9.1" r="0.6" />
        <circle cx="7.5" cy="9.1" r="0.6" />
        <circle cx="10.2" cy="9.1" r="0.6" />
      </g>
    </svg>
  </span>
</template>
