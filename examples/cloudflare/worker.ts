import type { Fetcher } from '@cloudflare/workers-types'
import { createBlogHandler, type Schedule } from '@samunohito/emblenote/cloudflare'
import schedule from './.emblenote/schedule.json'

const handle = createBlogHandler(schedule as Schedule)

export default {
  async fetch(request: Request, env: { ASSETS: Fetcher }) {
    return (await handle(request, env.ASSETS)) ?? env.ASSETS.fetch(request.url)
  },
}
