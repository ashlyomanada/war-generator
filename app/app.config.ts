export default defineAppConfig({
  ui: {
    colors: {
      primary: 'leaf',
      neutral: 'sage'
    },
    button: {
      slots: {
        base: 'transition-all duration-150'
      }
    },
    card: {
      slots: {
        root: 'rounded-2xl transition-colors duration-200'
      }
    }
  }
})
