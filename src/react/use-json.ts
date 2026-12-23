import { useEffect, useState } from 'react'

type JsonState<T> = { data?: T; error?: Error }

/** JSONを取得する。url が undefined の間は何もしない。 */
export function useJson<T>(url?: string): JsonState<T> {
  const [state, setState] = useState<JsonState<T> & { url: string }>()

  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    const { signal } = controller
    fetch(url, { signal, cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw Error(String(response.status))
        return response.json()
      })
      .then((data) => {
        if (!signal.aborted) setState({ url, data })
      })
      .catch((error) => {
        if (!signal.aborted) setState({ url, error })
      })
    return () => controller.abort()
  }, [url])

  // URLが変わった直後は前のURLの結果が残っているので、返さない。
  return state && state.url === url ? state : {}
}
