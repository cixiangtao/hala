import { defaultLocale, locales, LocalizedError, messageText, type Locale } from '@hala/protocol'
import { createContext, useContext, useMemo, type ReactNode } from 'react'

const copy = {
  close: ['关闭', 'Close'],
  running: ['运行中', 'Running'],
  answer: ['已完成', 'Completed'],
  error: ['失败', 'Failed'],
  cancelled: ['已停止', 'Stopped'],
  workspaceName: ['工作区 {workspace}', 'Workspace: {workspace}'],
  newWork: ['新建 Work 任务', 'New Work task'],
  newConversation: ['新建会话', 'New conversation'],
  workspace: ['工作区', 'Workspace'],
  today: ['今天', 'Today'],
  yesterday: ['昨天', 'Yesterday'],
  recent: ['最近 7 天', 'Past 7 days'],
  earlier: ['更早', 'Earlier'],
  searchWork: ['搜索任务', 'Search tasks'],
  workHistory: ['任务记录', 'Task history'],
  workHistoryEmpty: ['创建后的 Work 任务会出现在这里。', 'Your Work tasks will appear here.'],
  searchConversations: ['搜索会话', 'Search conversations'],
  chatHistory: ['会话记录', 'Conversation history'],
  chatHistoryEmpty: ['发起任务后，会话将保存在这里。', 'Your conversations will appear here.'],
  workTask: ['Work 任务', 'Work task'],
  noHistoryMatches: ['没有匹配的记录', 'No matching records'],
  workMode: ['工作模式', 'Work mode'],
  openNavigation: ['打开会话导航', 'Open conversation navigation'],
  closeNavigation: ['收起会话导航', 'Collapse conversation navigation'],
  closeRunDetails: ['关闭运行详情', 'Close run details'],
  openRunDetails: ['打开运行详情', 'Open run details'],
  conversationNavigation: ['会话导航', 'Conversation navigation'],
  runDetails: ['运行详情', 'Run details'],
  runToolCalls: ['{count} 次工具调用', '{count} tool calls'],
  runOneToolCall: ['1 次工具调用', '1 tool call'],
  viewTrace: ['查看{trace}', 'View {trace}'],
  viewToolCalls: ['查看 {trace}', 'View {trace}'],
  runStatusWithTools: ['{status}，{tools}', '{status}: {tools}'],
  workDeliverTo: [
    '描述要交付的文档，Work 会把它保存到 {workspace}。',
    'Describe what you want to deliver. Work will save it to {workspace}.',
  ],
  workDeliverToWorkspace: [
    '描述要交付的文档，Work 会把它保存到工作区。',
    'Describe what you want to deliver. Work will save it to the workspace.',
  ],
  askInWorkspace: [
    '在 {workspace} 中提问，随时查看工具调用。',
    'Ask about {workspace} and inspect tool calls as they happen.',
  ],
  localMode: ['本地测试模式', 'Local test mode'],
  modelMode: ['模型模式', 'Model mode'],
  defaultPrompt: ['描述一个任务，或继续追问…', 'Describe a task or ask a follow-up…'],
  taskContent: ['任务内容', 'Task prompt'],
  stopRun: ['停止运行', 'Stop run'],
  stop: ['停止', 'Stop'],
  sendTask: ['发送任务', 'Send task'],
  send: ['发送', 'Send'],
  processing: ['正在处理任务…', 'Working on your task…'],
  trace: ['执行轨迹', 'Run trace'],
  startTask: ['开始一个任务', 'Start a task'],
  examples: ['示例任务', 'Example tasks'],
  exampleStartup: ['查看启动方式', 'View startup instructions'],
  exampleStartupPrompt: ['这个项目怎么启动？', 'How do I start this project?'],
  exampleFiles: ['浏览目录', 'Browse files'],
  exampleFilesPrompt: ['列出工作区目录', 'List workspace files'],
  exampleSearch: ['搜索文本', 'Search text'],
  exampleSearchPrompt: ['搜索 README', 'Search README'],
  traceSteps: ['{count} 个步骤', '{count} steps'],
  traceOneStep: ['1 个步骤', '1 step'],
  toolComplete: ['完成', 'Done'],
  toolArguments: ['参数', 'Arguments'],
  toolResult: ['返回值', 'Result'],
  waitingForTool: ['等待返回…', 'Waiting for a result…'],
  waitingForRun: ['等待首次运行', 'Waiting for the first run'],
  traceEmpty: [
    '发送任务后，在这里查看步骤、工具参数和返回值。',
    'Send a task to see its steps, tool arguments, and results here.',
  ],
  finalAnswer: ['返回最终回答', 'Returned a final answer'],
  detailsView: ['运行详情视图', 'Run detail views'],
  availableTools: ['可用工具', 'Available tools'],
  handoffPending: ['正在转到 Work…', 'Opening Work…'],
  handoffToWork: ['去 Work 执行', 'Continue in Work'],
  originalConversation: ['原对话', 'Original conversation'],
  taskBrief: ['任务说明', 'Task brief'],
  deliverables: ['交付文件', 'Delivered files'],
  fileCreated: ['已新建', 'Created'],
  fileEdited: ['已修改', 'Edited'],
  fileRevision: ['第 {round} 轮', 'Turn {round}'],
  fileRevisionList: ['文件版本', 'File revisions'],
  fileRevisionLabel: ['第 {round} 轮 · 第 {revision} 次写入', 'Turn {round} · Write {revision}'],
  fileReviewView: ['文件审阅视图', 'File review views'],
  fileContent: ['文件内容', 'File content'],
  fileChanges: ['变更', 'Changes'],
  fileSnapshotMissing: ['这条旧记录只保存了文件路径。', 'This older record saved only the file path.'],
  filePatchMissing: [
    '此改动超出差异计算上限，可切换到文件内容查看写入结果。',
    'This edit exceeded the diff limit. Open File content to review the saved revision.',
  ],
  fileEmpty: ['空文件', 'Empty file'],
  chooseWorkspaceCurrent: ['选择工作区，当前 {label}', 'Choose workspace, current: {label}'],
  defaultWorkspace: ['默认工作区', 'Default workspace'],
  workspacePickFailed: ['无法选择工作区，请重试。', 'Could not choose a workspace. Try again.'],
  chooseWorkspace: ['选择工作区', 'Choose workspace'],
  availableWorkspaces: ['可选工作区', 'Available workspaces'],
  chooseFolder: ['选择文件夹…', 'Choose folder…'],
  waitingForFolder: ['正在等待系统文件夹选择…', 'Waiting for the system folder picker…'],
  contextTotal: ['Token · 输入估算', 'estimated input tokens'],
  contextOneToken: ['Token · 输入估算', 'estimated input token'],
  contextWindow: ['上下文窗口 {count} Token', 'Context window: {count} tokens'],
  contextInstructions: ['系统与任务指令', 'System and task instructions'],
  contextToolDefinitions: ['工具定义', 'Tool definitions'],
  contextHistory: ['对话历史', 'Conversation history'],
  contextToolHistory: ['历史工具调用与结果', 'Previous tool calls and results'],
  contextDraft: ['当前草稿', 'Current draft'],
  contextLocal: ['本地测试模式不消耗模型上下文。', 'Local test mode uses no model context.'],
  contextLoading: ['正在估算上下文…', 'Estimating context…'],
  contextUnavailable: [
    '当前模型连接未提供上下文分析。',
    'This model connection does not provide a context preview.',
  ],
  contextError: ['暂时无法分析上下文。', 'Could not estimate context.'],
  contextAnalysis: ['上下文分析', 'Context analysis'],
  context: ['上下文', 'Context'],
  contextUsage: ['估算的上下文占用', 'Estimated context usage'],
  contextWindowUnknown: ['当前模型的上下文窗口未知', 'The context window for this model is unknown'],
  contextDisclaimer: [
    '预览下一轮的首次请求。回答、新工具结果和推理消耗以实际运行为准。',
    'Estimates the first request of the next turn. Answers, new tool results, and reasoning count during the run.',
  ],
  contextRetry: ['重新分析', 'Retry estimate'],
  chooseModelCurrent: ['选择模型，当前 {model}', 'Choose model, current: {model}'],
  chooseModelCurrentEffort: [
    '选择模型，当前 {model}，推理强度 {effort}',
    'Choose model, current: {model}, reasoning effort: {effort}',
  ],
  effortOff: ['关闭', 'Off'],
  effortMinimal: ['最小', 'Minimal'],
  effortLow: ['低', 'Low'],
  effortMedium: ['中', 'Medium'],
  effortHigh: ['高', 'High'],
  effortExtraHigh: ['极高', 'Extra high'],
  effortMax: ['最高', 'Max'],
  backToModels: ['返回模型列表', 'Back to models'],
  defaultEffort: ['默认', 'Default'],
  modelAndReasoning: ['模型与推理', 'Model and reasoning'],
  reasoningEffort: ['推理强度', 'Reasoning effort'],
  searchModels: ['搜索模型', 'Search models'],
  searchModelPlaceholder: ['按名称或 ID 搜索', 'Search by name or ID'],
  availableModels: ['可选模型', 'Available models'],
  noModelMatches: ['没有匹配的预设模型。', 'No preset models match your search.'],
  connectToChooseModel: ['连接 OpenAI 后即可选择模型。', 'Connect OpenAI to select a model.'],
  otherModelId: ['其他模型 ID', 'Other model ID'],
  openModelConnections: ['打开模型接入', 'Open model connections'],
  openAiModelId: ['OpenAI 模型 ID', 'OpenAI model ID'],
  modelIdExample: ['例如 gpt-6.2-sol', 'For example, gpt-6.2-sol'],
  useModel: ['使用模型', 'Use model'],
  connectionAction: ['{action} {name}', '{action} {name}'],
  connectionSaved: ['{name} 连接已保存。', 'Saved the {name} connection.'],
  keyPlaceholder: ['输入 {name} API Key', 'Enter your {name} API key'],
  language: ['界面语言', 'Interface language'],
  image: ['图片', 'Image'],
  getApiKey: ['获取 API Key', 'Get an API key'],
  settings: ['设置', 'Settings'],
  settingsSections: ['设置分区', 'Settings sections'],
  generalSettings: ['通用', 'General'],
  themeSettings: ['主题', 'Theme'],
  appearance: ['外观', 'Appearance'],
  lightTheme: ['浅色', 'Light'],
  darkTheme: ['深色', 'Dark'],
  modelConnections: ['模型接入', 'Model connections'],
  modelConnectionsHelp: [
    '连接服务商后，在输入框选择模型。',
    'Connect a provider to choose models from the composer.',
  ],
  providers: ['模型服务商', 'Model providers'],
  connectionLoading: ['读取中…', 'Loading…'],
  connectionLoadFailed: ['读取失败', 'Could not load'],
  connectionConfigured: ['已配置', 'Connected'],
  connectionMissing: ['未配置', 'Not configured'],
  collapseConnection: ['收起', 'Collapse'],
  manageConnection: ['管理', 'Manage'],
  configureConnection: ['配置', 'Configure'],
  connectionTestPassed: [
    '连接成功，可以读取模型列表。',
    'Connection successful. The model list is accessible.',
  ],
  connectionLoadingDetails: ['正在读取连接配置…', 'Loading connection settings…'],
  connectionReload: ['重新读取', 'Reload'],
  storedKeyPlaceholder: ['已保存，留空沿用', 'Leave blank to use the saved key'],
  keyStorageHelp: ['密钥保存在本机。', 'The key is stored on this device.'],
  connectionTesting: ['正在测试…', 'Testing…'],
  connectionTest: ['测试连接', 'Test connection'],
  connectionSaving: ['正在保存…', 'Saving…'],
  connectionSave: ['保存连接', 'Save connection'],
  appTitle: ['Hala · 智能体工作台', 'Hala · Agent workbench'],
  loadingTools: ['正在读取可用工具…', 'Loading tools…'],
  newTask: ['新建任务', 'New task'],
  conversation: ['会话', 'Conversation'],
  streamReconnecting: ['实时连接中断，正在恢复…', 'The live connection dropped. Reconnecting…'],
  workFollowUp: ['追问结果，或补充下一步要求…', 'Ask about the result or describe the next step…'],
  workPrompt: ['描述交付物、资料和文件名…', 'Describe the deliverable, source material, and file name…'],
  loadingConversation: ['正在读取会话…', 'Loading conversation…'],
} as const satisfies Record<string, readonly [string, string]>

export type CopyKey = keyof typeof copy
export type UiCopy = (key: CopyKey, values?: Record<string, string | number>) => string

/** Resolves UI messages for hosts whose text is outside the React tree. */
export function copyFor(locale: Locale): UiCopy {
  const index = locales.indexOf(locale)
  return (key, values) =>
    copy[key][index].replace(/\{(\w+)\}/g, (match, name: string) => String(values?.[name] ?? match))
}

function createLocale(locale: Locale) {
  const t = copyFor(locale)
  return {
    locale,
    t,
    errorText: (error: unknown, fallback = messageText({ code: 'CONNECTION_FAILED' }, locale)): string => {
      if (error instanceof LocalizedError && error.notice) return messageText(error.notice, locale)
      return error instanceof Error && !(error instanceof TypeError) ? error.message : fallback
    },
  }
}

const LocaleContext = createContext(createLocale(defaultLocale))

/** Supplies a presentation language to the shared workbench components and their portals. */
export function LocaleScope({ locale, children }: { locale: Locale; children: ReactNode }) {
  const context = useMemo(() => createLocale(locale), [locale])
  return <LocaleContext.Provider value={context}>{children}</LocaleContext.Provider>
}

/** Reads the workbench language and resolves labels and API errors for the current render. */
export function useLocale() {
  return useContext(LocaleContext)
}
