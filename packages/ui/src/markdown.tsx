import ReactMarkdown from 'react-markdown'
import { cn } from 'cn'

/** Renders model answers with semantic text and code; tool evidence is shown verbatim elsewhere. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('ha-prose', className)}>
      <ReactMarkdown skipHtml components={{ img: ({ alt }) => <span>{alt || '图片'}</span> }}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
