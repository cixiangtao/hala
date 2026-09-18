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

从顶栏打开「模型设置」，填写 OpenAI API Key。可点击「测试连接」检查密钥能否读取模型列表。保存后，点击输入框左下角的模型菜单，从随前端发布的常用模型里选择，也可以通过「其他模型 ID」使用账号上的其他模型。工作台记住当前浏览器的选择。同一会话可以随时切换，单轮任务及其工具调用使用发送时选定的模型。模型循环最多发出八次模型请求。[OpenAI 模型列表接口](https://developers.openai.com/api/reference/resources/models/methods/list)

本机服务持久化密钥，页面重新打开时显示已保存状态。模型菜单提供「本地测试模式」。前端在 `apps/web/src/model-catalog.ts` 维护常用模型和显示名称，打开菜单直接读取这份列表。实际调用需使用账号有权访问且支持 Chat Completions 函数调用的模型。

如需调整启动参数，可将 `.env.example` 复制为 `.env`，填写下列选项并重启服务。

| 配置项                  | 用途                                                                |
| ----------------------- | ------------------------------------------------------------------- |
| `HALA_WORKSPACE`        | 工具访问的目录。默认 `examples/notes`，相对路径以仓库根目录为基准。 |
| `HALA_DATA_DIR`、`PORT` | 本机数据目录和 API 端口，默认分别为 `.data` 和 `4392`。             |

只读工具包括列目录、读取 UTF-8 文本和按行搜索字面文本。工具范围为工作区内可见文件，忽略点文件及常见依赖、构建目录。启用模型后，OpenAI 请求会包含本轮任务、会话历史及相关工具结果。

## 工作区包

| 包                    | 入口和职责                                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `@hala/protocol`      | 定义运行事件、状态、快照和模型设置的 API 类型。                                                                                  |
| `@hala/core`          | 装配 Cordis 服务，管理循环、工具调用和会话。                                                                                     |
| `@hala/plugin-openai` | `packages/plugins/openai` 提供 OpenAI 模型适配器和连接测试。                                                                     |
| `@hala/server`        | 提供模型设置、会话和任务 API。持久事件经过 SSE 推送，断线按序号续接。                                                            |
| `@hala/ui`            | `packages/ui/src/index.ts` 导出 React 基础组件、会话组件和工具轨迹。Tailwind 编译样式，Radix 处理浮层和展开交互，`cn` 合并类名。 |
| `@hala/web`           | `apps/web/src/main.tsx` 管理 URL、主题偏好和网络连接，组合 UI 包完成工作台。                                                     |

独立分发的插件各自使用 workspace 包。OpenAI 插件通过 Cordis 提供 `modelProvider`，核心在开跑时拿到该轮的 `ModelService`，运行循环只使用这一接口。SQLite 会话存储、工作区工具与固定循环是核心的内置插件，可在 `createRuntime` 装配时替换。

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

- `GET /api/config` 返回生效的循环、模型名、工作区、工具说明和密钥配置状态。
- `GET /api/model-settings` 返回服务商及密钥是否已保存。
- `POST /api/model-settings` 保存 `apiKey` 并返回运行配置，`POST /api/model-settings/test` 测试密钥能否读取列表。
- `GET /api/models` 查询当前密钥可见的对话模型，供 API 客户端主动发现。
- `GET /api/sessions` 列出已有任务的会话，`POST /api/sessions` 创建会话。
- `GET /api/sessions/:id` 读取带 `cursor` 的快照。
- `GET /api/sessions/:id/events?after=<cursor>` 先回放缺失事件，再持续推送。浏览器重连时使用 `Last-Event-ID`。
- `POST /api/sessions/:id/runs` 接受 `prompt` 和可选的 `model`，返回 HTTP 202 和运行 ID。传模型 ID 指定本轮模型，传 `null` 使用本地测试，省略则使用运行时默认值。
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
