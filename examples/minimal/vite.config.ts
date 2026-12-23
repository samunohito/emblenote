import { blog } from '@samunohito/emble-note/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [react(), blog({ title: 'Notebook', siteUrl: 'https://example.com' })] })
