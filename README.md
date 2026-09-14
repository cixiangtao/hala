# Hala

一个用 TypeScript 和 Cordis 编写的本地智能体。运行循环、模型、工具、会话存储独立装配。网页可以查看每一轮调用的真实输入、结果和结束原因。

项目名取自 Hala 果。许多楔形果块聚成一颗果实，对应插件组合成智能体的设计。[Hala 果的形态](https://www3.ctahr.hawaii.edu/hawnprop/plants/pan-tect.htm)

## 本地启动

使用 Node.js 24 和 pnpm 10.34.9。根目录的 `packageManager` 已固定版本，安装了其他 pnpm 版本时可以用 `corepack pnpm` 替换下面的 `pnpm`。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

开发工作台位于 <http://127.0.0.1:4391>，通过 Vite 代理访问本地 API。运行 `pnpm start` 会构建全部前端产物，再从 <http://127.0.0.1:4392> 提供工作台和 API。已有构建可用 `pnpm serve` 启动。

打开工作台，在居中的输入框填写任务，或点击「查看启动方式」运行示例。左侧可搜索和切换会话。点击回答下方的工具调用入口，可打开该轮参数和结果。手机上通过顶栏按钮或回答下方的入口打开抽屉。复制地址栏中的会话链接即可在本机另一个标签页回看。服务端在 `.data/sessions.sqlite` 保存记录，兼容原型的会话数据。

## 模型与工作区

初次配置可复制 `.env.example` 为 `.env`。编辑后重新启动服务。

| 配置项                           | 用途                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| `AGENT_PROFILE=scripted`         | 默认离线模式，固定步骤实际访问工作区。可以试启动说明、列目录、`搜索 Node`、读取不存在的文件。 |
| `AGENT_PROFILE=model`            | 由模型决定下一步，真实请求最多执行八轮。                                                      |
| `OPENAI_MODEL`、`OPENAI_API_KEY` | 模型名称与服务端密钥，选择支持 Chat Completions 函数调用的模型。                              |
| `OPENAI_BASE_URL`                | 可选。兼容服务的 API 根地址，例如提供方要求的 `/v1` 路径。                                    |
| `HALA_WORKSPACE`                 | 允许工具访问的目录。默认 `examples/notes`，相对路径按仓库根目录解析。                         |
| `HALA_DATA_DIR`、`PORT`          | 会话数据库目录和本地 API 端口，默认分别是 `.data` 和 `4392`。                                 |

只读工具包括列目录、读取 UTF-8 文本和按行搜索字面文本。点文件和常见依赖、构建目录不在工具范围内。使用模型模式时，模型服务将收到本轮任务、已完成轮次的问答以及相关文件证据。密钥仅在服务进程读取。

## 五个工作区包

| 包               | 入口和职责                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@hala/protocol` | `packages/protocol/src/index.ts` 定义运行事件、状态、快照和增量消息。                                                                             |
| `@hala/core`     | `packages/core/src/runtime.ts` 装配默认插件。可用 `createRuntime({ …, plugins: { tools, loop } })` 替换同名 Cordis 服务，模型与存储亦可独立替换。 |
| `@hala/server`   | `apps/server/src/http.ts` 提供会话与任务 API。持久事件经过 SSE 推送，断线按序号续接。                                                             |
| `@hala/ui`       | `packages/ui/src/index.ts` 导出 React 基础组件、会话组件和工具轨迹。Tailwind 编译样式，Radix 处理浮层和展开交互，`cn` 合并类名。                  |
| `@hala/web`      | `apps/web/src/main.tsx` 管理 URL、主题偏好和网络连接，组合 UI 包完成工作台。                                                                      |

### 独立使用 UI

```tsx
import { RunTimeline, ThemeScope } from '@hala/ui'
import '@hala/ui/styles.css'

export function Example() {
  return (
    <ThemeScope theme="light">
      <RunTimeline
        run={{
          id: 'example',
          profile: 'scripted',
          prompt: '列出目录',
          status: 'answer',
          events: [
            { kind: 'step', text: '检查目录' },
            {
              kind: 'request',
              text: '',
              calls: [{ id: 'tool-1', name: 'list_files', args: '{"path":"."}' }],
            },
            { kind: 'result', id: 'tool-1', text: 'README.md', failed: false },
            { kind: 'answer', text: '目录中有 README.md。' },
          ],
        }}
      />
    </ThemeScope>
  )
}
```

用 `pnpm --filter @hala/ui build` 独立构建 ESM、类型声明与 CSS。消费方使用 React 19、React DOM 19 和预编译的 `@hala/ui/styles.css`。样式省略全局 Preflight。基础组件接受 `className`，合并时以调用方传入的类为后置参数。主题可以局部覆盖，Radix Portal 跟随所属 `ThemeScope`。

```css
[data-hala-theme='ocean'] {
  --hala-action-bg: #075985;
  --hala-action-hover: #0c4a6e;
  --hala-action-fg: #ffffff;
  --hala-action-tint: #dff1fa;
  --hala-focus-ring: #036b9f;
}
```

### 本地 API

- `GET /api/config` 返回生效的循环、模型名、工作区和工具说明。
- `GET /api/sessions` 列出已有任务的会话，`POST /api/sessions` 创建会话。
- `GET /api/sessions/:id` 读取带 `cursor` 的快照。
- `GET /api/sessions/:id/events?after=<cursor>` 先回放缺失事件，再持续推送。浏览器重连时使用 `Last-Event-ID`。
- `POST /api/sessions/:id/runs` 接受 `{"prompt":"这个项目怎么启动？"}`，返回 HTTP 202 和运行 ID。
- `POST /api/sessions/:id/runs/:runId/cancel` 停止指定运行。同一会话同一时间只执行一个任务。

POST 使用 `application/json`。运行记录区分完整回答、工具返回、失败和取消。模型中途输出文字并请求工具时，循环会执行工具，再把结果交回模型。

## 验证

```sh
pnpm fmt          # Oxfmt 写入格式
pnpm lint         # Oxlint 快速检查
pnpm check        # 格式、类型感知 lint 和 TS 类型检查
pnpm test         # 运行时、API、SSE 与 React 组件测试
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e     # 独立临时数据库，桌面与手机浏览器
```

本机已有 Chrome 时可用 `PLAYWRIGHT_CHANNEL=chrome pnpm test:e2e`。自动化测试使用固定循环和本机模型替身，可离线运行。

设计参考 [DeepSeek Harness 的插件装配](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md) 和 [Pi 的运行事件](https://github.com/earendil-works/pi/tree/main/packages/agent)。
