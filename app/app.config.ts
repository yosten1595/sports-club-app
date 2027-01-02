// Nuxt UI の部品の見た目（画面設計書 1.6）。色の値は assets/css/main.css
export default defineAppConfig({
  ui: {
    // 3 色だけを使うので、ほかの名前も同じ色にそろえる
    colors: {
      primary: 'navy',
      secondary: 'navy',
      info: 'navy',
      success: 'navy',
      warning: 'alert',
      error: 'alert',
      neutral: 'ink',
    },
    button: {
      // 高さは 44px 以上（指で押しやすいように）
      slots: { base: 'min-h-11 justify-center cursor-pointer font-bold' },
      // 塗ったボタンは、重ねると濃くする（Nuxt UI の既定は薄くなる）
      compoundVariants: [
        {
          color: 'primary',
          variant: 'solid',
          class: 'hover:bg-primary-700 active:bg-primary-700',
        },
        { color: 'error', variant: 'solid', class: 'hover:bg-error-700 active:bg-error-700' },
      ],
      defaultVariants: { size: 'xl' },
    },
    // 文字は 16px 以上（小さいと、iPhone で押したときに画面が拡大される）
    input: {
      slots: { base: 'min-h-12' },
      variants: { variant: { outline: 'ring-default' } },
      defaultVariants: { size: 'xl' },
    },
    // 黒い面に白い文字。文の長さに合わせた幅にする。数秒で消えるので、×（close）は付けない
    toast: {
      slots: {
        root: 'mx-auto w-fit max-w-full rounded-md bg-inverted px-4 py-2.5 ring-0',
        wrapper: 'w-auto',
        title: 'text-base font-normal text-inverted',
      },
    },
    formField: {
      slots: {
        label: 'text-base font-bold',
        error: 'mt-0 text-sm leading-[1.55]',
        help: 'mt-0 text-sm leading-[1.55]',
      },
    },
  },
})
