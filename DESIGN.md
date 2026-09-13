---
name: Hala
description: 可逐步查看智能体工具调用的本地工作台
colors:
  surface: '#fffefb'
  sheet: '#f5f5ef'
  inset: '#edeee6'
  text: '#232e27'
  muted: '#59665c'
  border: '#d9dfd4'
  action-bg: '#27513d'
  action-fg: '#fff'
  rail: '#1c332a'
  rail-item: '#304c3d'
  rail-fg: '#eff3e9'
  rail-sub: '#c2cec0'
  error: '#9c3f2a'
typography:
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: '15px'
    lineHeight: 1.55
  answer:
    fontSize: '15px'
    lineHeight: 1.75
  heading:
    fontSize: '34px'
    lineHeight: 1.35
    letterSpacing: '-0.035em'
  button:
    fontSize: '13px'
    fontWeight: 500
    lineHeight: 1.4
  evidence:
    fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace"
    fontSize: '12px'
    lineHeight: 1.5
rounded:
  control: '9px'
  item: '7px'
  composer: '14px'
spacing:
  gap: '8px'
  card: '12px'
components:
  button-default:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    typography: '{typography.button}'
    padding: '6px 12px'
    rounded: '{rounded.control}'
  button-primary:
    backgroundColor: '{colors.action-bg}'
    textColor: '{colors.action-fg}'
    rounded: '{rounded.control}'
  button-ghost:
    backgroundColor: 'transparent'
    textColor: '{colors.text}'
    rounded: '{rounded.control}'
  input:
    backgroundColor: '{colors.surface}'
    padding: '8px 10px'
    rounded: '{rounded.control}'
  card:
    backgroundColor: '{colors.surface}'
    padding: '{spacing.card}'
    rounded: '{rounded.control}'
  session-current:
    backgroundColor: '{colors.rail-item}'
    textColor: '{colors.rail-fg}'
    rounded: '{rounded.item}'
    padding: '10px 8px'
  tool-result:
    backgroundColor: '{colors.sheet}'
    typography: '{typography.evidence}'
    padding: '7px'
---

# Hala 设计系统

## Overview

会话导航像一本深绿色的封面，对话与执行轨迹占据两种浅纸色的内页。橙色 Hala 果标出现在导航和回答署名处，六块果瓣在较小尺寸下仍能一起辨认。

## Colors

深叶绿用于主操作，墨绿色导航承载会话历史。正文使用暖白底，执行详情使用较暗一档的纸色，问题气泡和行内代码再加深一档。失败文本使用独立的错误色。深色主题沿用相同角色，把主操作切换为浅绿色。

主题由 `ThemeScope` 的 `--hala-*` 变量控制。组件按用途取色，浮层挂载在所属主题内。

## Typography

中文正文随环境使用苹方、微软雅黑等无衬线字体。欢迎标题在桌面和手机分别使用 34 和 28 像素。对话正文采用比操作区更宽的行距，命令、文件名和工具结果使用等宽字体。工具结果保留空格和换行。

## Layout

大屏以 216 像素宽的会话栏起始，对话占据弹性中栏，右侧轨迹栏占 23%，最窄 272 像素。宽度降至 1099 像素时，轨迹改用右侧抽屉，会话栏收至 195 像素。降至 719 像素时，会话也改用左侧抽屉。对话记录独立滚动，输入框留在底部并预留手机安全区。

## Elevation & Depth

正文、导航与轨迹靠底色和细分隔线区分。底部输入区使用淡阴影，内部获得焦点时外框变色。打开抽屉时，半透明遮罩覆盖下方工作台。

## Shapes

按钮、输入框与基础卡片共用控件圆角。会话行和工具调用框更紧凑，输入区外框更舒展。用户气泡的右下角收紧，沿右侧对齐。圆点配合状态文字和时间线标记。

## Components

- **Button 与 IconButton** 使用默认、主要、轻量三种外观。主要按钮承担发送或停止，轻量按钮用于工具栏和查看轨迹。键盘焦点使用外描边，图标按钮提供操作名称。
- **Card 与 Input** 使用相同的底色、描边和圆角。会话搜索框融入深色导航，当前会话使用较亮的行底色。
- **Markdown 与 ToolCallDetails** 分别呈现回答和执行证据。回答中的代码具有独立样式。展开工具调用能看到参数和原始结果，较长结果可在框内滚动。
- **Composer** 在任务运行时将发送按钮切换为停止按钮。Enter 发送，Shift+Enter 换行，中文输入法选字期间保留键盘输入。

## Do's and Don'ts

- 扩展主题时同时检查内容区、会话栏和抽屉中的键盘焦点。
- 工具成功、失败和停止均提供可读的状态文字。
- 展示返回值时保留工具提供的原文。Markdown 排版用于模型回答。
