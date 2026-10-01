import ReactMarkdown from 'react-markdown'
import { cn } from 'cn'
import { useLocale } from './locale.js'

/** Renders model answers with semantic text and code; tool evidence is shown verbatim elsewhere. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  const { t } = useLocale()
  return (
    <div className={cn('ha-prose', className)}>
      <ReactMarkdown skipHtml components={{ img: ({ alt }) => <span>{alt || t('image')}</span> }}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
