import { blog } from '@samunohito/emble-note/vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwind(), blog({ basePath: '/notes', title: 'Notebook', siteUrl: 'https://example.com' })],
})
