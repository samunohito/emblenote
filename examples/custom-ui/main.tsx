import { Blog, type BlogComponents, type MarkdownOptions } from '@samunohito/emble-note/react'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './app.css'

const components: BlogComponents = {
  PostCard: ({ post, href, onClick, className }) => <a {...{ href, onClick, className }}>{post.title}</a>,
  ArticleFooter: ({ post }) => <footer>{post.id}</footer>,
}

// 描画のたびに作り直すと本文も作り直されるため、コンポーネントの外で定義する。
const markdown: MarkdownOptions = {
  classNames: { h2: 'text-xl underline' },
  components: { h2: ({ node, ...props }) => <h3 {...props} /> },
}

function App() {
  const [pathname, setPathname] = useState(location.pathname)
  useEffect(() => {
    const sync = () => setPathname(location.pathname)
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  function navigate(path: string) {
    history.pushState(null, '', path)
    setPathname(path)
  }

  return (
    <main className="max-w-3xl mx-auto p-6">
      <h1 className="text-3xl">Portfolio</h1>
      <input aria-label="メモ" className="border my-4" />
      <Blog
        router={{ pathname, navigate }}
        headingLevel={2}
        classNames={{ articleTitle: 'text-2xl', postCard: 'block py-2' }}
        components={components}
        markdown={markdown}
      />
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
