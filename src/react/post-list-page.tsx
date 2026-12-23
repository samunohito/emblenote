import type { Post } from '../core/types.js'
import { useBlog, useBlogList } from './blog-provider.js'
import { ErrorMessage, LoadingMessage, PostDate } from './parts.js'
import { Slot, useView } from './view.js'

export function PostListPage() {
  const { headingLevel, labels } = useView()
  const { categories, category, setCategory, tags, tag, setTag, pages } = useBlogList()
  const Title = `h${headingLevel}` as const
  return (
    <>
      <Title>{labels.list}</Title>
      <SearchInput />
      {categories.length > 0 && (
        <div role="group" aria-label={labels.category}>
          {categories.map((value) => (
            <FilterButton key={value} name="Category" value={value} current={category} onChange={setCategory} />
          ))}
        </div>
      )}
      {tags.length > 0 && (
        <div role="group" aria-label={labels.tag}>
          <Slot name="TagList">
            {tags.map((value) => (
              <FilterButton key={value} name="Tag" value={value} current={tag} onChange={setTag} />
            ))}
          </Slot>
        </div>
      )}
      <ListContent />
      {pages > 1 && <Pagination />}
    </>
  )
}

function SearchInput() {
  const { labels } = useView()
  const { query, setQuery } = useBlogList()
  return (
    <Slot name="SearchInput" value={query} onChange={setQuery}>
      <input
        type="search"
        placeholder={labels.search}
        aria-label={labels.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
    </Slot>
  )
}

type FilterButtonProps = {
  name: 'Category' | 'Tag'
  value: string
  current: string
  onChange: (value: string) => void
}

function FilterButton({ name, value, current, onChange }: FilterButtonProps) {
  const selected = value === current
  // 選択中のものをもう一度押すと解除する。
  const toggle = () => onChange(selected ? '' : value)
  return (
    <span>
      <Slot name={name} as="span" value={value} selected={selected} onClick={toggle}>
        <button type="button" aria-pressed={selected} onClick={toggle}>
          {value}
        </button>
      </Slot>
    </span>
  )
}

function ListContent() {
  const { labels } = useView()
  const { loading, error, results, isSearching, category, tag } = useBlogList()
  const isReady = !loading && !error
  return (
    <>
      {isReady && results.length > 0 && <PostList />}
      {/* 中身が変わったときに読み上げられるよう、伝えることがない間も要素を残す。 */}
      <div role="status">
        {isReady && results.length > 0 && (isSearching || category || tag) && labels.resultCount(results.length)}
        {loading && <LoadingMessage />}
        {error && <ErrorMessage error={error} />}
        {isReady && !results.length && <Slot name="Empty">{labels.empty}</Slot>}
      </div>
    </>
  )
}

function PostList() {
  const { isSearching, results, visiblePosts } = useBlogList()
  const list = (
    <Slot name="PostList" posts={visiblePosts}>
      {visiblePosts.map((post) => (
        <div key={post.slug}>
          <PostCard post={post} />
        </div>
      ))}
    </Slot>
  )
  if (!isSearching) return list
  return (
    <Slot name="SearchResults" posts={results}>
      {list}
    </Slot>
  )
}

function PostCard({ post }: { post: Post }) {
  const linkProps = useBlog().link(post)
  return (
    <Slot name="PostCard" post={post} {...linkProps}>
      <a {...linkProps}>
        <PostDate post={post} /> <strong>{post.title}</strong>
      </a>
    </Slot>
  )
}

function Pagination() {
  const { labels } = useView()
  const { page, pages, setPage } = useBlogList()
  return (
    <Slot name="Pagination" as="nav" page={page} pages={pages} onPageChange={setPage}>
      <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
        {labels.prev}
      </button>{' '}
      {page}/{pages}{' '}
      <button type="button" disabled={page === pages} onClick={() => setPage(page + 1)}>
        {labels.next}
      </button>
    </Slot>
  )
}
