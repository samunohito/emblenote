import { useEffect, useState } from 'react'

export type JsonState<T> = {
  data?: T
  error?: Error
  /** 同じURLを取得し直している間で、前回の結果を返しているか */
  stale?: boolean
}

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
    return () => {
      controller.abort()
      // 次に同じURLを取得するときは、取得し直すまで前回のデータだけを返す。前回のエラーは解消しているかもしれない。
      setState((current) => (current?.data ? { url: current.url, data: current.data, stale: true } : undefined))
    }
  }, [url])

  // URLが変わった直後は前のURLの結果が残っているので、返さない。
  return state && state.url === url ? state : {}
}
