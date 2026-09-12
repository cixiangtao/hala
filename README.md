# Hala

一个从零实现的 TypeScript 智能体，用于学习可替换的运行循环如何与模型、工具、会话协作。Cordis 装配服务，网页显示对话及逐步工具记录。

项目名取自 Hala 果。许多楔形果块聚成一颗果实，就像模型、工具和运行循环这些插件共同组成一个智能体。[Hala 果的形态](https://www3.ctahr.hawaii.edu/hawnprop/plants/pan-tect.htm)

## 本地启动

使用 Node.js 24 或更高版本。

```sh
npm ci
npm start
```

打开 <http://127.0.0.1:4392>，点击「这个项目怎么启动？」。默认的固定测试循环会列出示例目录、读取 README，返回文件里的启动说明。「读取不存在的文件」用于观察错误。地址栏中的会话链接支持刷新和再次打开，历史记录位于服务端的 `.data/sessions.sqlite`。

## 切换真实模型

将 `.env.example` 复制为 `.env`，设置 `OPENAI_API_KEY` 和 `OPENAI_MODEL`，选择支持 Chat Completions 函数调用的模型。把 `AGENT_PROFILE` 从 `scripted` 改为 `model`，重启服务即可复用同一个网页。可选的 `OPENAI_BASE_URL` 可以指向兼容端点。密钥只在服务端读取。模型服务会收到本轮任务、同一会话已完成的问答与工具结果。

| 启动配置 | 谁决定下一步 | 如何结束 |
| --- | --- | --- |
| `scripted` | 固定测试脚本选择工具，实际读取示例文件 | 脚本返回答案，或记录工具错误 |
| `model` | 模型响应决定是否请求工具，循环执行后将结果送回 | 完整的停止响应带正文即产生最终回答。截断、中断、达到步数上限会单独记录 |

## 读代码

```mermaid
flowchart LR
  Web[网页] --> Host[本地 HTTP 服务]
  Host --> Session[会话服务 / SQLite]
  Host --> Loop[运行循环]
  Loop --> Tools[工作区只读工具]
  Loop --> Model[模型适配器]
  Model --> API[模型 API]
```

1. `src/contracts.ts` 定义工具、模型、循环、会话和事件的接口。
2. `src/runtime.ts` 用 Cordis 加载一种循环，为每轮取出历史消息、保存事件并处理取消。
3. `src/plugins/loops.ts` 提供两种可替换的循环。固定循环只依赖工具，模型循环还依赖模型服务；每轮最多八次模型请求。
4. `src/plugins/tools.ts` 校验并执行工具调用，仅能列目录和读取 `examples/notes` 下的小型文本文件。
5. `src/plugins/sessions.ts` 按顺序记录步骤、工具请求、结果和终态。已完成轮次的工具证据可用于后续模型请求。
6. `web/main.tsx` 通过 HTTP 提交任务，按需轮询当前会话，即使关闭页面任务也能在本地服务中继续运行。

`npm test` 运行离线测试，包含调用本地模拟模型端点的 SDK 集成测试。`npm run build` 运行类型检查并构建网页，之后可用 `npm run serve` 启动已有构建。

架构设计参考 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md) 的插件装配方式和 [Pi](https://github.com/earendil-works/pi/tree/main/packages/agent) 的运行事件。当前使用 Cordis 4 候选版本，依赖版本由锁文件固定。
