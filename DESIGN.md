---
name: Hala
description: 可逐步查看智能体工具调用的本地工作台
colors:
  action-bg: '#171717'
  action-fg: '#fff'
  action-text: '#171717'
  action-tint: '#ededed'
  focus-ring: '#767676'
  canvas: '#ffffff'
  surface: '#ffffff'
  sheet: '#f9f9f9'
  inset: '#f4f4f4'
  rail: '#f0f2f6'
  rail-item: '#e3e7ee'
  text: '#171717'
  muted: '#626262'
  border: '#e9e9e9'
  outline: '#dedede'
  overlay: '#00000066'
  scroll: '#b6b6b6'
  error: '#a02f42'
  ok: '#356b55'
typography:
  heading:
    fontSize: '32px'
    fontWeight: 550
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
  composer: '20px'
  circle: '50%'
  inset: '6px'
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
  composer-send:
    backgroundColor: '{colors.action-bg}'
    textColor: '{colors.action-fg}'
    rounded: '{rounded.circle}'
    width: '36px'
    height: '36px'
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

工作台采用 Codex 桌面客户端的布局。左侧导航显示项目与会话，主区用不同底色和内侧圆角与导航区分。首页在主区居中放置输入框、工作区底栏和快捷任务。进入会话后，记录独立滚动，后续输入固定在底部。

Hala 果标由六块紫色果瓣构成，出现在顶栏与会话导航抽屉。界面使用线形图标和中性配色。

**Key Characteristics:**

- 浅蓝灰侧栏、独立主区与对比鲜明的圆形发送按钮。
- 回答前显示工具摘要，原始执行记录按需展开。
- 同一套组件可在独立的浅色或深色主题作用域内使用。

## Colors

### Primary

- `action-bg` 在浅色为近黑，在深色为近白，用于发送、停止和运行中色点。`action-text` 用于链接与选中状态的文字，`action-tint` 用于选中背景和文本选区。
- 键盘焦点使用 `focus-ring`。独立控件为 2 px 外描边，组合输入框改用外框变色。

### Neutral

- `canvas` 用于主区顶栏和对话底面，`surface` 用于输入框和工具卡。`rail` 为会话导航提供浅蓝灰底，深色下使用较冷的石墨灰。运行详情使用 `sheet`。
- `inset` 用于用户气泡、工作区底栏、行内代码和普通按钮悬停，`rail-item` 用于会话列表的悬停态与选中态。输入区和模型工具栏共用一个表面。
- `text` 和 `muted` 区分主内容与辅助文字。区域主要靠底色区分，分隔线和浮层边缘用低对比度的 `border`，字段边界用稍清晰的 `outline`。
- 运行中、完成、失败和停止分别使用 `action-bg`、`ok`、`error` 和 `muted`，色点伴随状态文字。

**The Theme Scope Rule.** 组件、对话框与提示浮层继承所属 `ThemeScope` 的 `--hala-*` 变量。发送和停止按钮在深色主题使用亮底深字。

## Typography

正文使用包含苹方、Segoe UI 与微软雅黑的无衬线回退栈（15 px，行高 1.55），回答用更宽的行距（1.75）。按钮用 13 px，工作区、模式与运行状态等辅助文字多用 12 px。工具名、参数、返回值和代码使用等宽字体。

起始页标题为 32 px，行高 1.24、字重 550。719 px 及以下收至 28 px。顶栏字标为 16 px。顶栏标题、面板小标题和桌面设置输入框用 14 px，手机输入框用 16 px。单项工具状态用 11 px。

## Layout

- 桌面首页和会话页默认展开左侧导航，顶栏按钮可收起或重新展开。桌面导航宽 268 px，在 720–1079 px 宽度下为 216 px。设置入口在导航底部，导航收起后出现在顶栏。
- 1080 px 起，运行详情按需停靠在右侧，宽度为 `min(344px, 31vw)`。低于 1080 px 使用右抽屉。719 px 及以下，会话导航也切换为左抽屉。两侧抽屉宽度为 `min(350px, 89vw)`。
- 工作台高为 `100dvh`。首页和对话列宽上限分别为 43 rem 和 48 rem，两侧间距随可用宽度变化（`clamp(16px, 5%, 40px)`）。有消息时记录独立滚动，输入区固定在对话区底部并预留安全区。手机首页在快捷任务后展示历史记录。
- 标准顶栏高 52 px。手机顶栏高 56 px，另计顶部安全区。手机设置入口在会话导航抽屉底部。

**The On-Demand Details Rule.** 顶栏打开运行详情，回答前的摘要定位到该轮执行轨迹。切到可用工具时，摘要恢复收起状态。

## Elevation & Depth

日常界面通过实色层次和细线分区。输入框用轻阴影标记主动操作区域。抽屉通过半透明遮罩与底层区分，关闭栏在长内容滚动时停在抽屉顶部。系统允许动效时，遮罩淡入 160 ms，侧抽屉进入用 190 ms 滑动。

## Shapes

任务输入框和居中对话框使用 20 px 圆角。桌面主区内侧边缘、卡片、模型浮层和用户气泡使用 16 px。发送与停止按钮使用正圆。列表行和常规控件使用 8 px，工具返回值代码块使用 6 px。两侧抽屉沿视口直边贴合。

## Components

### Button 与 IconButton

常用的 shadcn/ui 按钮样式包括主要、描边和轻量。描边和轻量按钮悬停用内嵌底色，主要按钮悬停时加深填色。图标按钮提供可访问的操作名称，通用禁用态降低不透明度。

### Input、Textarea 与 Card

共用主题表面。字段用控件圆角和字段描边，快捷任务逐行排列并用细线分隔。会话搜索用整体边框表示焦点，当前会话通过灰蓝底与字重标记。

### Composer

新任务的工作区入口占用输入框下方的独立底栏。模型名称和当前推理档位共用输入框内的一个入口，浮层用滑块显示所选模型支持的离散档位，并提供模型列表、搜索和自定义 ID。任务文本为空或暂不可发送时，发送键为灰色禁用态。运行时切换到停止按钮。Enter 发送，Shift+Enter 换行，中文输入法组字时由输入法处理 Enter。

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
