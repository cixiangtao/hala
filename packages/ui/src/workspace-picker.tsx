import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Folder, Plus } from 'lucide-react'
import type { Workspace } from '@hala/protocol'
import { Field, FieldLabel } from './components/field.js'
import { Alert } from './layout.js'
import { Button, Input, Popover } from './primitives.js'

/** Chooses the directory for a new conversation or Work task and registers local directories. */
export function WorkspacePicker({
  defaultId,
  value,
  workspaces,
  disabled,
  onChange,
  onAdd,
}: {
  defaultId: string
  value: string
  workspaces: Workspace[]
  disabled?: boolean
  onChange: (id: string) => void
  onAdd: (directory: string) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [path, setPath] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const pathId = useId()
  const current = workspaces.find(({ id }) => id === value)
  const label = value === defaultId ? '默认工作区' : (current?.name ?? '工作区')
  const options = workspaces.toSorted((a, b) => Number(b.id === defaultId) - Number(a.id === defaultId))

  useEffect(() => {
    if (open && adding) input.current?.focus()
  }, [open, adding])

  function close() {
    setOpen(false)
    setAdding(false)
    setPath('')
    setError('')
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || disabled || !path.trim()) return
    setPending(true)
    setError('')
    try {
      await onAdd(path.trim())
      close()
    } catch (error) {
      setError(error instanceof Error ? error.message : '无法添加工作区，请重试。')
    } finally {
      setPending(false)
    }
  }

  return (
    <Popover
      label="选择工作区"
      open={open && !disabled}
      onOpenChange={(next) => {
        if (next) setOpen(true)
        else if (!pending) close()
      }}
      trigger={
        <Button
          className="ha-workspace-trigger"
          variant="outline"
          aria-label={'选择工作区，当前 ' + label}
          title={current?.directory}
          disabled={disabled}
        >
          <Folder data-icon="inline-start" />
          <span>{label}</span>
          <ChevronDown data-icon="inline-end" />
        </Button>
      }
    >
      <div className="ha-workspace-menu">
        <ul className="ha-workspace-options" aria-label="可选工作区">
          {options.map(({ id, name, directory }) => (
            <li key={id}>
              <Button
                variant="ghost"
                className="ha-workspace-option"
                aria-pressed={id === value}
                disabled={pending}
                title={directory}
                onClick={() => {
                  onChange(id)
                  close()
                }}
              >
                <span>
                  <strong>{id === defaultId ? '默认工作区' : name}</strong>
                  <small>{directory}</small>
                </span>
                {id === value && <Check data-icon="inline-end" />}
              </Button>
            </li>
          ))}
        </ul>
        {adding ? (
          <form className="ha-workspace-add" onSubmit={(event) => void add(event)}>
            <Field>
              <FieldLabel htmlFor={pathId}>本机目录的绝对路径</FieldLabel>
              <Input
                id={pathId}
                ref={input}
                value={path}
                placeholder="/Users/…/Projects/my-app"
                spellCheck={false}
                autoComplete="off"
                readOnly={pending}
                aria-invalid={Boolean(error)}
                onChange={(event) => setPath(event.target.value)}
              />
            </Field>
            {error && <Alert>{error}</Alert>}
            <Button type="submit" disabled={pending || !path.trim()}>
              {pending ? '正在添加…' : '添加并选择'}
            </Button>
          </form>
        ) : (
          <Button className="ha-workspace-add-trigger" variant="ghost" onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" />
            添加目录
          </Button>
        )}
      </div>
    </Popover>
  )
}
