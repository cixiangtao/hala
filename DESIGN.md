---
name: Hala
description: 可逐步查看智能体工具调用的本地工作台
colors:
  action-bg: '#874efe'
  action-fg: '#fff'
  action-text: '#6d28d9'
  action-tint: '#ede9fe'
  focus-ring: '#7c3aed'
  canvas: '#fafafa'
  surface: '#ffffff'
  sheet: '#f8f8fa'
  inset: '#f0f0f3'
  rail: '#f1f1f4'
  rail-item: '#e7e7ec'
  text: '#202027'
  muted: '#5c5e6c'
  border: '#e8e8ee'
  outline: '#d5d5df'
  overlay: '#18181e66'
  scroll: '#b0b1bf'
  error: '#a02f42'
  ok: '#356b55'
typography:
  heading:
    fontSize: '36px'
    fontWeight: 690
    lineHeight: 1.24
    letterSpacing: '-0.028em'
  heading-mobile:
    fontSize: '28px'
  brand:
    fontSize: '20px'
  input-mobile:
    fontSize: '16px'
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Segoe UI', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: '15px'
    lineHeight: 1.55
  answer:
    fontSize: '15px'
    lineHeight: 1.75
  subtitle:
    fontSize: '14px'
  button:
    fontSize: '13px'
    fontWeight: 550
    lineHeight: 1.4
  label:
    fontSize: '12px'
  caption:
    fontSize: '11px'
  evidence:
    fontFamily: "'SFMono-Regular', Consolas, ui-monospace, monospace"
    fontSize: '12px'
    lineHeight: 1.55
rounded:
  control: '8px'
  card: '16px'
  dialog: '20px'
  composer: '22px'
  inset: '6px'
  composer-action: '12px'
  user-bubble: '16px'
  inline-code: '4px'
spacing:
  gap: '8px'
  block: '12px'
  card: '14px'
components:
  button-default:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    typography: '{typography.button}'
    rounded: '{rounded.control}'
    padding: '6px 11px'
  button-primary:
    backgroundColor: '{colors.action-bg}'
    textColor: '{colors.action-fg}'
    typography: '{typography.button}'
    rounded: '{rounded.control}'
    padding: '6px 11px'
  button-ghost:
    backgroundColor: 'transparent'
    textColor: '{colors.text}'
    typography: '{typography.button}'
    rounded: '{rounded.control}'
    padding: '6px 11px'
  input:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    typography: '{typography.body}'
    rounded: '{rounded.control}'
    padding: '8px 10px'
  card:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.card}'
    padding: '{spacing.card}'
  session-current:
    backgroundColor: '{colors.rail-item}'
    textColor: '{colors.text}'
    rounded: '{rounded.control}'
    padding: '6px 11px'
  composer:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.composer}'
    padding: '0'
  tool-result:
    backgroundColor: '{colors.sheet}'
    textColor: '{colors.text}'
    typography: '{typography.evidence}'
    rounded: '{rounded.inset}'
    padding: '9px'
---

# Hala 设计系统

## Overview

**Creative North Star: "Hala 本地工作台"**

对话是阅读和输入的主工作面。工作区和会话集中在左侧，起始页的标题、输入框与示例共用一条左边线。浅色使用白色与中性灰，深色使用石墨灰。紫色标记主要操作和当前选择。

Hala 果标由六块紫色果瓣构成，出现在导航和回答署名。界面使用线形图标及简短文字标明操作。

**Key Characteristics:**

- 中性灰表面与紫色主操作。
- 回答前显示工具摘要，原始执行记录按需展开。
- 同一套组件可在独立的浅色或深色主题作用域内使用。

## Colors

### Primary

- `action-bg` 固定为 `#874EFE`，用于发送、停止和运行中色点。`action-text` 用于链接与选中状态的文字，`action-tint` 用于选中背景和文本选区。
- 键盘焦点使用 `focus-ring`。独立控件为 2 px 外描边，组合输入框改用外框变色。

### Neutral

- `canvas` 用于工作台顶栏和对话底面，`surface` 用于输入框和工具卡，`rail` 与 `sheet` 分别用于会话导航和运行详情。
- `inset` 用于用户气泡、行内代码和普通按钮悬停，`rail-item` 用于会话列表的悬停态。输入框的底部工具栏沿用 `sheet`。
- `text` 和 `muted` 区分主内容与辅助文字。区域主要靠底色区分，分隔线和浮层边缘用低对比度的 `border`，字段边界用稍清晰的 `outline`。
- 运行中、完成、失败和停止分别使用紫色、`ok`、`error` 和 `muted`，色点伴随状态文字。

**The Theme Scope Rule.** 组件、对话框与提示浮层继承所属 `ThemeScope` 的 `--hala-*` 变量。主按钮在两种主题中共用紫底与白字。深色主题使用更浅的强调文字和焦点描边。

## Typography

正文使用包含苹方、Segoe UI 与微软雅黑的无衬线回退栈（15 px，行高 1.55），回答用更宽的行距（1.75）。按钮用 13 px，工作区、模式与运行状态等辅助文字多用 12 px。工具名、参数、返回值和代码使用等宽字体。

起始页标题为 36 px，行高 1.24、字重 690。719 px 及以下收至 28 px。字标为 20 px。顶栏标题、面板小标题和桌面设置输入框用 14 px，手机输入框用 16 px。键盘提示和单项工具状态用 11 px。

## Layout

- 桌面左侧导航显示工作区、会话搜索和会话列表。导航宽 232 px，可通过顶栏收起。在 720–1079 px 宽度下导航宽 216 px。
- 1080 px 起，运行详情按需停靠在右侧，宽度为 `min(344px, 31vw)`。低于 1080 px 使用右抽屉。719 px 及以下，会话导航也切换为左抽屉。两侧抽屉宽度为 `min(350px, 89vw)`。
- 工作台高为 `100dvh`。对话列宽上限为 46 rem，两侧间距随可用宽度变化（`clamp(16px, 5%, 40px)`）。有消息时记录独立滚动，输入区固定在对话区底部并预留安全区。空会话的标题、输入和示例在对话列上方左对齐，窄屏的示例依次纵向排列。
- 标准顶栏高 54 px。手机顶栏高 56 px，另计顶部安全区。手机顶栏和抽屉关闭图标的触控区为 44 × 44 px。

**The On-Demand Details Rule.** 顶栏打开运行详情，回答前的摘要定位到该轮执行轨迹。切到可用工具时，摘要恢复收起状态。

## Elevation & Depth

日常界面通过实色层次和细线分区。抽屉通过半透明遮罩与底层区分，关闭栏在长内容滚动时停在抽屉顶部。系统允许动效时，遮罩淡入 160 ms，侧抽屉进入用 190 ms 滑动。

## Shapes

任务输入框和居中对话框分别使用 22 px 和 20 px 圆角。卡片、模型浮层和用户气泡使用 16 px，发送与新建会话按钮使用 12 px。列表行和常规控件使用 8 px，工具返回值代码块使用 6 px。两侧抽屉沿视口直边贴合。

## Components

### Button 与 IconButton

常用的 shadcn/ui 按钮样式包括主要、描边和轻量。描边和轻量按钮悬停用内嵌底色，主要按钮悬停时加深填色。图标按钮提供可访问的操作名称，通用禁用态降低不透明度。

### Input、Textarea 与 Card

共用主题表面。字段用控件圆角和字段描边，卡片用独立的圆角和细分隔线。会话搜索用整体边框表示焦点，当前会话通过浅紫底与字重标记。

### Composer

在空会话中搭配可直接运行的示例任务。输入字段下方的工具栏用细线分区。模型名称和当前推理档位共用一个入口，浮层用滑块显示所选模型支持的离散档位，并提供模型列表、搜索和自定义 ID。任务文本为空或暂不可发送时，发送键为灰色禁用态。运行时切换到停止按钮。Enter 发送，Shift+Enter 换行，中文输入法组字时由输入法处理 Enter。

发送键旁的上下文图标打开输入预览。空间充足时，图标旁显示估算的窗口占比。浮层先显示输入总量和已知窗口大小，再按系统与任务指令、工具定义、对话历史、历史工具调用与结果以及草稿分项显示。

Work 任务页顶部保留原任务说明和历次交付路径，底部使用同一个输入组件追加要求。追加内容与对应的执行摘要按轮次排列，停止操作集中在输入区。

### Inspector 与 ToolCallDetails

对话内的执行摘要显示工具数量、真实工具名和运行状态，读屏描述同步提供工具名和状态。详情支持切换「执行轨迹」与「可用工具」。展开工具调用时箭头翻转，参数和原始返回值各占一个等宽代码块，最大高度为 300 px，超出后独立滚动。

### 基础组件与主题

基础组件使用 shadcn/ui 的 Base UI Nova 风格。`packages/ui/src/styles.css` 将 Hala 的浅色和深色变量映射到 shadcn/ui 的语义颜色与圆角。对话框、抽屉和锚定浮层挂载到当前 `ThemeScope`，继承对应的主题。工具详情折叠与运行详情标签页交给 Base UI 处理状态和键盘操作。

## Do's and Don'ts

### Do:

- **Do** 为运行中、失败和停止提供可读的状态文字。
- **Do** 在会话、侧栏和浮层中使用当前主题的可见键盘焦点。
- **Do** 保留工具返回值的原文与换行。

### Don't:

- **Don't** 对工具返回值应用模型回答的 Markdown 排版。
