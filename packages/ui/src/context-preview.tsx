import { useState } from 'react'
import { ChartNoAxesColumnIncreasing } from 'lucide-react'
import type { ContextAnalysis } from '@hala/protocol'
import { Button, Popover } from './primitives.js'

/** Snapshot shown by the composer while the host analyzes the next request. */
export type ContextPreviewState =
  | { status: 'local' | 'loading' | 'unavailable' | 'error' }
  | { status: 'ready'; analysis: ContextAnalysis }

const categories = [
  ['instructions', '系统与任务指令'],
  ['toolDefinitions', '工具定义'],
  ['history', '对话历史'],
  ['toolHistory', '历史工具调用与结果'],
  ['draft', '当前草稿'],
] as const satisfies readonly [keyof ContextAnalysis['tokens'], string][]

const statusText = {
  local: '本地测试模式不消耗模型上下文。',
  loading: '正在估算上下文…',
  unavailable: '当前模型连接未提供上下文分析。',
  error: '暂时无法分析上下文。',
}

const formatTokens = new Intl.NumberFormat('zh-CN')
const formatPercent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 })

/** Shows a local estimate for the next request and its input breakdown. */
export function ContextPreview({ state, onRetry }: { state: ContextPreviewState; onRetry?: () => void }) {
  const [open, setOpen] = useState(false)
  const analysis = state.status === 'ready' ? state.analysis : undefined
  const total = Object.values(analysis?.tokens ?? {}).reduce((sum, amount) => sum + amount, 0)
  const capacity = analysis?.contextWindow
  const ratio = capacity ? total / capacity : 0
  const percent = ratio > 0 && ratio < 0.001 ? '<0.1%' : formatPercent.format(ratio)
  return (
    <Popover
      label="上下文分析"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button className="ha-context-trigger" variant="ghost" aria-label="上下文分析" title="上下文分析">
          <ChartNoAxesColumnIncreasing data-icon="inline-start" aria-hidden="true" />
          <span>{capacity ? percent : '上下文'}</span>
        </Button>
      }
    >
      <div className="ha-context-panel">
        <h2>上下文分析</h2>
        {state.status === 'ready' ? (
          <>
            <div className="ha-context-total">
              <span>
                <strong>{formatTokens.format(total)}</strong> Token · 输入估算
              </span>
              {capacity ? <span>{percent}</span> : null}
            </div>
            {capacity ? (
              <>
                <meter
                  className="ha-context-meter"
                  min={0}
                  max={capacity}
                  value={Math.min(total, capacity)}
                  aria-label="估算的上下文占用"
                  aria-valuetext={percent}
                />
                <p className="ha-context-note">上下文窗口 {formatTokens.format(capacity)} Token</p>
              </>
            ) : (
              <p className="ha-context-note">当前模型的上下文窗口未知</p>
            )}
            <dl className="ha-context-breakdown">
              {categories.map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{formatTokens.format(state.analysis.tokens[key])}</dd>
                </div>
              ))}
            </dl>
            <p className="ha-context-note">
              预览下一轮的首次请求。回答、新工具结果和推理消耗以实际运行为准。
            </p>
          </>
        ) : (
          <>
            <output className="ha-context-note">{statusText[state.status]}</output>
            {state.status === 'error' && onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                重新分析
              </Button>
            )}
          </>
        )}
      </div>
    </Popover>
  )
}
