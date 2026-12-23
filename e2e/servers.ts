// playwright.config.ts が起動し、テストが接続するサンプルのURL。
const HOST = '127.0.0.1'

function server(port: number) {
  return { host: HOST, port, url: `http://${HOST}:${port}` }
}

export const servers = {
  minimal: server(5420),
  customUi: server(5421),
  cloudflare: server(5422),
}
