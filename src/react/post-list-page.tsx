import type { Post } from '../core/types.js'
import { useBlog } from './blog-provider.js'
import { ErrorMessage, LoadingMessage, PostDate, useLabels } from './parts.js'
import { Slot } from './slot.js'
import type { HeadingTag } from './types.js'
import type { PaginationState } from './use-pagination.js'

export function PostListPage({ pagination }: { pagination: PaginationState }) {
  const { options, categories, category, setCategory, tags, tag, setTag } = useBlog()
  const labels = useLabels()
  const Title: HeadingTag = `h${options.headingLevel ?? 1}`
  const backToFirstPage = () => pagination.setPage(1)

  /** 選択中のものをもう一度押すと解除する。 */
  function toggle(value: string, selected: string, select: (value: string) => void) {
    select(value === selected ? '' : value)
    backToFirstPage()
  }

  return (
    <>
      <Title>{labels.list}</Title>
      <SearchInput onSearch={backToFirstPage} />
      {categories.length > 0 && (
        <div role="group" aria-label={labels.category}>
          {categories.map((value) => (
            <FilterButton
              key={value}
              name="Category"
              value={value}
              pressed={value === category}
              onClick={() => toggle(value, category, setCategory)}
            />
          ))}
        </div>
      )}
      {tags.length > 0 && (
        <div role="group" aria-label={labels.tag}>
          <Slot name="TagList">
            {tags.map((value) => (
              <FilterButton
                key={value}
                name="Tag"
                value={value}
                pressed={value === tag}
                onClick={() => toggle(value, tag, setTag)}
              />
            ))}
          </Slot>
        </div>
      )}
      <ListContent visiblePosts={pagination.visiblePosts} />
      {pagination.pages > 1 && <Pagination {...pagination} />}
    </>
  )
}

function SearchInput({ onSearch }: { onSearch: () => void }) {
  const { query, search } = useBlog()
  const labels = useLabels()
  const handleSearch = (value: string) => {
    search(value)
    onSearch()
  }
  return (
    <Slot name="SearchInput" value={query} search={handleSearch}>
      <input
        type="search"
        placeholder={labels.search}
        aria-label={labels.search}
        value={query}
        onChange={(event) => handleSearch(event.target.value)}
      />
    </Slot>
  )
}

type FilterButtonProps = { name: 'Category' | 'Tag'; value: string; pressed: boolean; onClick: () => void }

function FilterButton({ name, value, pressed, onClick }: FilterButtonProps) {
  return (
    <span>
      <Slot name={name} as="span" value={value} onClick={onClick}>
        <button type="button" aria-pressed={pressed} onClick={onClick}>
          {value}
        </button>
      </Slot>
    </span>
  )
}

function ListContent({ visiblePosts }: { visiblePosts: Post[] }) {
  const { loading, error, query, results } = useBlog()
  if (loading) return <LoadingMessage />
  if (error) return <ErrorMessage error={error} />

  const list = <PostList posts={visiblePosts} />
  if (!query) return list
  return (
    <Slot name="SearchResults" posts={results}>
      {list}
    </Slot>
  )
}

function PostList({ posts }: { posts: Post[] }) {
  const labels = useLabels()
  if (!posts.length) return <Slot name="Empty">{labels.empty}</Slot>
  return (
    <Slot name="PostList" posts={posts}>
      {posts.map((post) => (
        <div key={post.slug}>
          <PostCard post={post} />
        </div>
      ))}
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

function Pagination({ page, pages, setPage }: Omit<PaginationState, 'visiblePosts'>) {
  const labels = useLabels()
  return (
    <Slot name="Pagination" as="nav" page={page} pages={pages} setPage={setPage}>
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
