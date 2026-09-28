import { strict as assert } from 'node:assert'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRuntime, type ModelProvider } from '@hala/core'
import { skillsPlugin } from '@hala/plugin-skills'
import { test } from 'vitest'

test('Agent Skills 的目录、显式选择和资源访问随会话工作区解析', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'hala-skills-'))
  const global = join(parent, 'global')
  const project = join(parent, 'project')
  const root = join(project, '.agents', 'skills')
  const fallback = join(global, 'report')
  const selected = join(root, 'report')
  let runtime: Awaited<ReturnType<typeof createRuntime>> | undefined
  try {
    await mkdir(fallback, { recursive: true })
    await mkdir(join(selected, 'references'), { recursive: true })
    await mkdir(join(root, 'invalid'), { recursive: true })
    await writeFile(join(fallback, 'SKILL.md'), '---\nname: report\ndescription: 全局周报\n---\nGLOBAL_BODY')
    await writeFile(join(selected, 'SKILL.md'), '---\nname: report\ndescription: 项目周报\n---\nPROJECT_BODY')
    await writeFile(
      join(root, 'invalid', 'SKILL.md'),
      '---\nname: other\ndescription: 忽略名称不匹配\n---\nINVALID_BODY',
    )
    await writeFile(join(selected, 'references', 'format.md'), '项目模板')
    await symlink(join(fallback, 'SKILL.md'), join(selected, 'references', 'outside.md'))
    let preview = ''
    let initial = ''
    const provider: ModelProvider = {
      current: () => ({
        service: {
          analyzeContext({ taskInstructions }) {
            preview = taskInstructions ?? ''
            return {
              contextWindow: null,
              tokens: { instructions: 0, history: 0, toolDefinitions: 0, toolHistory: 0, draft: 0 },
            }
          },
          async decide(messages, tools, _signal, instructions) {
            assert.ok(tools.some(({ name }) => name === 'read_skill'))
            initial = instructions ?? ''
            const last = messages.at(-1)
            if (last?.role === 'tool') return { kind: 'answer', text: last.text }
            if (last?.role === 'user' && last.text.startsWith('$report'))
              return { kind: 'answer', text: '已选中周报 Skill' }
            return {
              kind: 'tools',
              text: '',
              calls: [
                { id: 'body', name: 'read_skill', args: '{"name":"report"}' },
                {
                  id: 'outside',
                  name: 'read_skill',
                  args: '{"name":"report","path":"references/outside.md"}',
                },
                { id: 'format', name: 'read_skill', args: '{"name":"report","path":"references/format.md"}' },
              ],
            }
          },
        },
      }),
    }
    runtime = await createRuntime({
      directory: parent,
      database: ':memory:',
      profile: 'model',
      plugins: {
        modelProvider: { provide: ['modelProvider'], apply: (ctx) => ctx.provide('modelProvider', provider) },
        skillProvider: skillsPlugin(global),
      },
    })
    const workspace = await runtime.workspaces!.add(project)
    const chat = runtime.createSession(workspace.id)
    const scope = { mode: 'chat', sessionId: chat, model: 'fixture' } as const
    assert.ok((await runtime.availableTools(scope)).some(({ name }) => name === 'read_skill'))
    await runtime.analyzeContext({ ...scope, prompt: '写周报' })
    assert.match(preview, /项目周报/)
    assert.doesNotMatch(preview, /全局周报|PROJECT_BODY|INVALID_BODY/)
    await runtime.start(chat, '写周报', 'fixture').done
    assert.equal(initial, preview)
    const events = runtime.sessions.get(chat)?.runs[0].events ?? []
    assert.match(
      events.find((event) => event.kind === 'result' && event.id === 'body')?.text ?? '',
      /PROJECT_BODY/,
    )
    assert.ok(events.some((event) => event.kind === 'result' && event.id === 'outside' && event.failed))
    assert.equal(events.at(-1)?.text, '项目模板')

    await runtime.analyzeContext({ ...scope, prompt: '$report 写周报' })
    assert.match(preview, /PROJECT_BODY/)
    await runtime.start(chat, '$report 写周报', 'fixture').done
    assert.equal(initial, preview)
    await runtime.analyzeContext({ mode: 'chat', model: 'fixture', prompt: '$report 写周报' })
    assert.match(preview, /GLOBAL_BODY/)
    assert.doesNotMatch(preview, /PROJECT_BODY/)
  } finally {
    await runtime?.close()
    await rm(parent, { recursive: true, force: true })
  }
})
