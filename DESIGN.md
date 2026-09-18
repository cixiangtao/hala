---
name: Hala
description: 可逐步查看智能体工具调用的本地工作台
colors:
  action-bg: '#964628'
  action-hover: '#7d361d'
  action-fg: '#fff'
  action-tint: '#f4e5dc'
  focus-ring: '#a4512e'
  surface: '#fdfdfe'
  sheet: '#f6f7fa'
  inset: '#eef0f4'
  rail: '#f0f2f6'
  rail-item: '#e1e5ed'
  text: '#1e2430'
  muted: '#586171'
  border: '#dfe3eb'
  outline: '#cbd1dc'
  overlay: '#15203758'
  scroll: '#b7becb'
  error: '#a02f42'
  ok: '#356b55'
typography:
  heading:
    fontSize: '34px'
    fontWeight: 690
    lineHeight: 1.25
    letterSpacing: '-0.028em'
  heading-mobile:
    fontSize: '28px'
  brand:
    fontSize: '22px'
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
  control: '9px'
  card: '14px'
  composer: '19px'
  inset: '6px'
  composer-action: '11px'
  user-bubble: '15px'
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
  button-primary-hover:
    backgroundColor: '{colors.action-hover}'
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
    padding: '12px 13px 11px'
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

对话是阅读和输入的主工作面。会话导航与运行详情各有一层冷灰底，炭黑字色用于任务和结果，铜色让主要操作和当前状态容易找到。

Hala 果标由六块暖铜色果瓣构成，出现在导航、欢迎页和回答署名。界面使用线形图标及简短文字标明操作。

**Key Characteristics:**

- 冷灰表面、炭黑字色和铜色操作。
- 对话居中，执行证据随用随开。
- 同一套组件可在独立的浅色或深色主题作用域内使用。

## Colors

### Primary

- 铜色 `action-bg` 用于发送、停止、运行中色点和正文链接，悬停用 `action-hover`。浅铜底 `action-tint` 用于展开的轨迹入口和文本选区。
- 键盘焦点使用 `focus-ring`。独立控件为 2 px 外描边，组合输入框改用外框变色。

### Neutral

- `surface` 是对话区、输入框和工具卡底色，`rail` 与 `sheet` 分别用于会话导航和运行详情。
- `inset` 用于用户气泡、行内代码和普通按钮悬停，`rail-item` 用于当前会话及激活的详情切换项。
- `text` 和 `muted` 区分主内容与辅助文字。细分隔线用 `border`，字段边界用 `outline`。
- 运行中、完成、失败和停止分别使用铜色、`ok`、`error` 和 `muted`，色点伴随状态文字。

**The Theme Scope Rule.** 组件、对话框与提示浮层继承所属 `ThemeScope` 的 `--hala-*` 变量。上方色值为浅色默认值，深色沿用同一组角色，主要操作配亮铜底和深色前景。

## Typography

正文使用包含苹方、Segoe UI 与微软雅黑的无衬线回退栈（15 px，行高 1.55），回答用更宽的行距（1.75）。按钮用 13 px，工作区、模式与运行状态等辅助文字多用 12 px。工具名、参数、返回值和代码使用等宽字体。

欢迎标题为 34 px，行高 1.25、字重 690。719 px 及以下收至 28 px。字标为 22 px。顶栏标题、面板小标题和桌面设置输入框用 14 px，手机输入框用 16 px。键盘提示和单项工具状态用 11 px。

## Layout

- 桌面默认显示会话导航和弹性的对话区。导航宽 244 px，可通过顶栏收起。在 720–1079 px 宽度下导航宽 216 px。
- 1080 px 起，运行详情按需停靠在右侧，宽度为 `min(338px, 31vw)`。低于 1080 px 使用右抽屉。719 px 及以下，会话导航也切换为左抽屉。两侧抽屉宽度为 `min(350px, 89vw)`。
- 工作台高为 `100dvh`。对话列宽上限为 46 rem，两侧间距随可用宽度变化（`clamp(14px, 5%, 42px)`）。有消息时记录独立滚动，输入区固定在对话区底部并预留安全区。空会话的欢迎区、输入框和示例在中间成组排列，短屏可以纵向滚动。
- 标准顶栏高 58 px。手机顶栏高 56 px，另计顶部安全区。手机顶栏和抽屉关闭图标的触控区为 44 × 44 px。

**The On-Demand Details Rule.** 顶栏打开运行详情，回答下的入口定位到该轮执行轨迹。

## Elevation & Depth

日常界面通过冷灰层次和细线分区。抽屉通过半透明遮罩与底层区分，关闭栏在长内容滚动时停在抽屉顶部。系统允许动效时，遮罩淡入 160 ms，侧抽屉进入用 190 ms 滑动。

## Shapes

控件与工具调用容器共用 9 px 圆角，基础卡与居中对话框用 14 px，任务输入框外壳用 19 px。工具代码块和提示浮层用较小的 6 px 圆角。用户气泡沿右侧对齐，使用统一的 15 px 圆角。

## Components

### Button 与 IconButton

包含默认、主要和轻量三种样式，默认最小高度为 36 px。默认和轻量按钮悬停用内嵌底色，主要按钮悬停用深铜色。图标按钮提供可访问的操作名称，通用禁用态降低不透明度。

### Input、Textarea 与 Card

共用主题表面。字段用控件圆角和字段描边，卡片用独立的圆角和细分隔线。会话搜索用整体边框表示焦点，当前会话通过灰色底与字重标记。

### Composer

在空会话中搭配可直接运行的示例任务。任务文本为空或暂不可发送时，发送键为灰色禁用态。运行时切换到停止按钮。Enter 发送，Shift+Enter 换行，中文输入法组字时由输入法处理 Enter。

### Inspector 与 ToolCallDetails

详情支持切换「执行轨迹」与「可用工具」。展开工具调用时箭头翻转，参数和原始返回值各占一个等宽代码块，最大高度为 300 px，超出后独立滚动。

### Dialog 与 Tooltip

对话框、提示浮层与工具详情折叠使用 Radix。导航、工具详情和标签页通过原生或 ARIA 属性表达当前状态。

## Do's and Don'ts

### Do:

- **Do** 为运行中、失败和停止提供可读的状态文字。
- **Do** 在会话、侧栏和浮层中使用当前主题的可见键盘焦点。
- **Do** 保留工具返回值的原文与换行。

### Don't:

- **Don't** 对工具返回值应用模型回答的 Markdown 排版。
