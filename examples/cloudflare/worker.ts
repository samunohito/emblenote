import type { Fetcher } from '@cloudflare/workers-types'
import { createBlogHandler } from '@samunohito/vite-blog/cloudflare'
import type { Schedule } from '@samunohito/vite-blog/core'
import schedule from './.vite-blog/schedule.json'

const handle = createBlogHandler(schedule as Schedule)

export default {
  async fetch(request: Request, env: { ASSETS: Fetcher }) {
    return (await handle(request, env.ASSETS)) ?? env.ASSETS.fetch(request.url)
  },
}
