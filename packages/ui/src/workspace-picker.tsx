import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Folder, FolderOpen } from 'lucide-react'
import type { Workspace } from '@hala/protocol'
import { Alert } from './layout.js'
import { Button, Popover } from './primitives.js'

/** Chooses the directory for a new conversation or Work task and registers local directories. */
export function WorkspacePicker({
  defaultId,
  value,
  workspaces,
  disabled,
  onChange,
  onPick,
}: {
  defaultId: string
  value: string
  workspaces: Workspace[]
  disabled?: boolean
  onChange: (id: string) => void
  onPick: (signal: AbortSignal) => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController>(null)
  const current = workspaces.find(({ id }) => id === value)
  const label = value === defaultId ? '默认工作区' : (current?.name ?? '工作区')
  const options = workspaces.toSorted((a, b) => Number(b.id === defaultId) - Number(a.id === defaultId))

  useEffect(() => () => request.current?.abort(), [])

  function close() {
    setOpen(false)
    setError('')
  }

  async function pick() {
    if (request.current || disabled) return
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError('')
    try {
      const selected = await onPick(controller.signal)
      if (selected && !controller.signal.aborted) close()
    } catch (error) {
      if (!controller.signal.aborted)
        setError(error instanceof Error ? error.message : '无法选择工作区，请重试。')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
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
        <div className="ha-workspace-add">
          {error && <Alert>{error}</Alert>}
          <Button
            className="ha-workspace-add-trigger"
            variant="ghost"
            disabled={pending}
            onClick={() => void pick()}
          >
            <FolderOpen data-icon="inline-start" />
            选择文件夹…
          </Button>
          {pending && <output className="ha-workspace-pending">正在等待系统文件夹选择…</output>}
        </div>
      </div>
    </Popover>
  )
}
