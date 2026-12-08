// shadcn-vue dialog composition, using the project's installed Reka primitives.
import { defineComponent, h } from 'vue'
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent as Content,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from 'reka-ui'
import { cn } from '../../lib/utils.js'
export { DialogRoot as Dialog, DialogTitle, DialogDescription, DialogClose }
export const DialogContent = defineComponent({
  inheritAttrs: false,
  props: { sheet: Boolean },
  setup:
    (props, { attrs, slots }) =>
    () =>
      h(
        DialogPortal,
        {},
        {
          default: () => [
            h(DialogOverlay, {
              class: cn(
                'store-sheet-overlay fixed inset-0 z-50 bg-ink/35',
                props.sheet ? 'max-md:backdrop-blur-xs' : 'backdrop-blur-sm',
              ),
            }),
            h(
              Content,
              {
                ...attrs,
                class: cn(
                  'fixed z-50 bg-paper text-ink shadow-[0_24px_100px_rgb(0_0_0/12%)] focus:outline-none',
                  props.sheet
                    ? 'store-sheet-content inset-y-0 right-0 flex w-full max-w-[430px] flex-col border-l border-line max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:max-h-[85dvh] max-md:max-w-none max-md:overflow-hidden max-md:rounded-t-[2rem] max-md:border-t max-md:border-l-0 max-md:border-white/75 max-md:bg-white/80 max-md:shadow-[0_-18px_50px_rgba(17,17,17,0.18),inset_0_1px_1.5px_rgba(255,255,255,0.92)] max-md:backdrop-blur-2xl max-md:backdrop-saturate-180'
                    : 'left-1/2 top-1/2 grid max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-6 overflow-y-auto rounded-3xl p-6 sm:p-8',
                  attrs.class,
                ),
              },
              slots,
            ),
          ],
        },
      ),
})
