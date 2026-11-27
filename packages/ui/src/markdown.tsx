import { lazy, memo, Suspense } from 'react'
import { cn } from 'cn'
import { useLocale } from './locale.js'

function ImageLabel({ alt }: { alt?: string }) {
  const { t } = useLocale()
  return <span>{alt || t('image')}</span>
}

const components = { img: ImageLabel }

interface MarkdownProps {
  children: string
  className?: string
  streaming?: boolean
}

const Renderer = lazy(async () => {
  const { Streamdown, defaultRehypePlugins } = await import('streamdown')
  // Keep Streamdown's sanitizers without interpreting the model's raw HTML.
  const rehypePlugins = Object.entries(defaultRehypePlugins)
    .filter(([name]) => name !== 'raw')
    .map(([, plugin]) => plugin)
  const linkSafety = { enabled: false }
  return {
    default: function Renderer({ children, className, streaming = false }: MarkdownProps) {
      return (
        <Streamdown
          className={className}
          mode={streaming ? 'streaming' : 'static'}
          isAnimating={streaming}
          controls={false}
          lineNumbers={false}
          skipHtml
          rehypePlugins={rehypePlugins}
          linkSafety={linkSafety}
          components={components}
        >
          {children}
        </Streamdown>
      )
    },
  }
})

/** Renders model text and repairs incomplete Markdown while new output is arriving. */
export const Markdown = memo(function Markdown({ children, className, streaming }: MarkdownProps) {
  const prose = cn('ha-prose', className)
  return (
    <Suspense fallback={<div className={cn(prose, 'whitespace-pre-wrap')}>{children}</div>}>
      <Renderer className={prose} streaming={streaming}>
        {children}
      </Renderer>
    </Suspense>
  )
})
