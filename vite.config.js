import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { SITE_URL } from './src/lib/site.js'

// index.html uses %SITE_URL% for absolute link-preview image URLs (see src/lib/site.js).
const siteUrl = () => ({
  name: 'site-url',
  transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', SITE_URL),
})

export default defineConfig({
  plugins: [react(), tailwindcss(), siteUrl()],
})
