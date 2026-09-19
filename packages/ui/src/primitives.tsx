import { createContext, useContext, useState, useId, type ComponentProps, type ReactNode } from 'react'
import * as D from '@radix-ui/react-dialog'
import * as P from '@radix-ui/react-popover'
import * as T from '@radix-ui/react-tooltip'
import { X } from 'lucide-react'
import { cn } from 'cn'

export type Theme = 'light' | 'dark' | (string & {})
const PortalTarget = createContext<HTMLElement | null>(null)
/** Portalled children inherit this scope's CSS variables, including custom themes. */
export function ThemeScope({
  theme = 'light',
  children,
  className,
  ...rest
}: ComponentProps<'div'> & { theme?: Theme }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <div {...rest} ref={setContainer} data-hala-theme={theme} className={cn('ha-root', className)}>
      <PortalTarget.Provider value={container}>
        <T.Provider delayDuration={350}>{children}</T.Provider>
      </PortalTarget.Provider>
    </div>
  )
}
export function Button({
  variant = 'default',
  type = 'button',
  className,
  ...props
}: ComponentProps<'button'> & { variant?: 'default' | 'primary' | 'ghost' }) {
  return (
    <button
      type={type}
      {...props}
      className={cn(
        'ha-button',
        variant === 'primary' && 'ha-primary',
        variant === 'ghost' && 'ha-ghost',
        className,
      )}
    />
  )
}
export function IconButton({
  label,
  className,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Button {...props} aria-label={label} className={cn('ha-icon', className)}>
      {children}
    </Button>
  )
}
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={cn('ha-card', className)} />
}
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input {...props} className={cn('ha-input', className)} />
}
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea {...props} className={cn('ha-textarea', className)} />
}
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const container = useContext(PortalTarget)
  return (
    <T.Provider>
      <T.Root>
        <T.Trigger asChild>{children}</T.Trigger>
        <T.Portal container={container}>
          <T.Content sideOffset={6} className="ha-tip">
            {label}
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  )
}

/** Renders anchored content within the trigger's theme scope. */
export function Popover({
  trigger,
  children,
  open,
  onOpenChange,
  label,
  className,
}: {
  trigger: ReactNode
  children: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  label: string
  className?: string
}) {
  const container = useContext(PortalTarget)
  return (
    <P.Root open={open} onOpenChange={onOpenChange}>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal container={container}>
        <P.Content
          className={cn('ha-popover', className)}
          aria-label={label}
          side="top"
          align="start"
          sideOffset={7}
          collisionPadding={12}
        >
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  )
}

export function Dialog({
  title,
  trigger,
  children,
  open,
  onOpenChange,
  side = 'center',
  className,
}: {
  title: string
  trigger?: ReactNode
  children: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  side?: 'left' | 'right' | 'center'
  className?: string
}) {
  const container = useContext(PortalTarget)
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal container={container}>
        <D.Overlay className="ha-overlay" />
        <D.Content className={cn('ha-dialog', 'ha-dialog-' + side, className)} aria-describedby={undefined}>
          <header className="ha-dialog-head">
            <D.Title>{title}</D.Title>
            <D.Close asChild>
              <IconButton label="关闭" variant="ghost">
                <X size={17} />
              </IconButton>
            </D.Close>
          </header>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
/** Six separate keys form the Hala mark. */
export function BrandMark({ size = 30 }: { size?: number }) {
  const id = useId()
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="ha-mark">
      <defs>
        <path id={id} d="M31 5 Q33 3 35 6 L43 17 Q44 19 42 21 L35 29 Q33 31 31 29 L23 21 Q21 19 23 16Z" />
      </defs>
      {[0, 60, 120, 180, 240, 300].map((a, i) => (
        <use
          key={a}
          href={'#' + id}
          transform={'rotate(' + a + ' 32 32)'}
          fill={['#ec8d45', '#dc7137', '#c45b32', '#ed984e', '#f5b66a', '#f6a351'][i]}
        />
      ))}
    </svg>
  )
}
