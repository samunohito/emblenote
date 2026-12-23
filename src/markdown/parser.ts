import type { Root } from 'mdast'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified } from 'unified'

export const parser: { parse(value: string): Root } = unified().use(remarkParse).use(remarkGfm)
