import type { ComponentType } from 'react'
import { useBlog } from './blog-provider.js'
import { cx } from './class-names.js'
import type { HeadingTag, SlotBaseProps, Slots } from './types.js'

type SlotProps<K extends keyof Slots> = Omit<Slots[K], 'className'> & {
  name: K
  /** 差し替えがないときに使うタグ */
  as?: 'div' | 'span' | 'article' | 'header' | 'footer' | 'nav' | HeadingTag
}

/**
 * 利用者が差し替えられる部品。
 * components に同名の部品があれば全ての props を渡し、なければ children をタグで包む。
 */
export function Slot<K extends keyof Slots>({ name, as: Tag = 'div', children, ...props }: SlotProps<K>) {
  const { components, classNames } = useBlog().options
  const classKey = uncapitalize(name)
  const className = cx(`vb-${classKey}`, classNames?.[classKey])

  const Custom = components?.[name] as ComponentType<SlotBaseProps> | undefined
  if (Custom) {
    return (
      <Custom {...props} className={className}>
        {children}
      </Custom>
    )
  }
  return <Tag className={className}>{children}</Tag>
}

function uncapitalize<T extends string>(text: T) {
  return (text[0].toLowerCase() + text.slice(1)) as Uncapitalize<T>
}
