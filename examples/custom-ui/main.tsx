import { Blog } from '@samunohito/vite-blog/react'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './app.css'

function App() {
  const [path, setPath] = useState(location.pathname)
  useEffect(() => {
    const sync = () => setPath(location.pathname)
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  return (
    <main className="max-w-3xl mx-auto p-6">
      <h1 className="text-3xl">Portfolio</h1>
      <input aria-label="メモ" className="border my-4" />
      <Blog
        postId={path.split('/notes/')[1] ?? ''}
        onNavigate={(url) => {
          history.pushState(null, '', url)
          setPath(url)
        }}
        headingLevel={2}
        classNames={{ articleTitle: 'text-2xl', h2: 'text-xl underline', postCard: 'block py-2' }}
        components={{
          h2: ({ node, ...props }) => <h3 {...props} />,
          PostCard: ({ post, href, onClick, className }) => <a {...{ href, onClick, className }}>{post.title}</a>,
          ArticleFooter: ({ post }) => <footer>{post.id}</footer>,
        }}
      />
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
