import { defineConfig } from '@playwright/test'
import { servers } from './e2e/servers.js'

const { minimal, customUi, cloudflare } = servers

function viteDev(example: string, { host, port, url }: typeof minimal) {
  return { command: `pnpm exec vite examples/${example} --host ${host} --port ${port} --strictPort`, url }
}

export default defineConfig({
  testDir: 'e2e',
  webServer: [
    viteDev('minimal', minimal),
    viteDev('custom-ui', customUi),
    {
      command: `pnpm exec wrangler dev --local --ip ${cloudflare.host} --port ${cloudflare.port}`,
      cwd: 'examples/cloudflare',
      url: cloudflare.url,
    },
  ],
})
