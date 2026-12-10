import { strict as assert } from 'node:assert'
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRuntime, type ModelProvider } from '@lohu/core'
import { skillsPlugin } from '@lohu/plugin-skills'
import { test } from 'vitest'
import { openSkillSettings } from '../apps/server/src/skill-settings.ts'

test('Agent Skills 的目录、显式选择和资源访问随会话工作区解析', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'lohu-skills-'))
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

test('设置列出所有 Skill 来源，且启停不会影响其他工作区或已创建的默认会话', async ({ onTestFinished }) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'lohu-skills-scope-')))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const project = join(root, 'project')
  const global = join(root, '.agents', 'skills')
  const legacy = join(root, 'data', 'skills')
  const linked = join(root, 'linked-skills')
  const plugin = join(root, 'plugin')
  async function writeSkill(root: string, name: string, description: string) {
    const folder = join(root, name)
    await mkdir(folder, { recursive: true })
    await writeFile(
      join(folder, 'SKILL.md'),
      `---\nname: ${name}\ndescription: ${description}\n---\nTest Skill`,
    )
  }
  await Promise.all([
    writeSkill(join(project, '.agents', 'skills'), 'report', '工作区周报'),
    writeSkill(global, 'report', '全局周报'),
    writeSkill(legacy, 'report', '旧版周报'),
    writeSkill(legacy, 'archive', '旧目录独有的技能'),
    writeSkill(linked, 'linked', '共享目录中的软链接'),
    writeSkill(plugin, 'summarize', '插件摘要'),
  ])
  await symlink(join(linked, 'linked'), join(global, 'linked'), 'dir')
  await symlink(join(linked, 'linked'), join(project, '.agents', 'skills', 'linked'), 'dir')
  const settings = await openSkillSettings(join(root, 'settings.json'), [legacy, global], () => [
    { plugin: 'reports', directory: plugin, allowedRoot: root },
  ])
  const runtime = await createRuntime({
    directory: project,
    database: ':memory:',
    managedWorkspaceRoot: join(root, '.lohu'),
    profile: 'scripted',
    plugins: { skillProvider: skillsPlugin(settings.catalog) },
  })
  onTestFinished(() => runtime.close())
  const workspace = await runtime.workspaces!.add(project)
  const defaultWorkspace = runtime.workspaces!.get(runtime.workspaces!.defaultId)!
  const current = runtime.sessions.get(runtime.createSession())!.workspace!
  const sibling = runtime.sessions.get(runtime.createSession())!.workspace!

  const reportState = async (workspace: typeof current) =>
    (await settings.list(workspace)).filter(({ name }) => name === 'report')
  assert.deepEqual(
    (await settings.list(current))
      .filter(({ source }) => source === 'global')
      .map(({ name, description }) => [name, description]),
    [
      ['archive', '旧目录独有的技能'],
      ['linked', '共享目录中的软链接'],
      ['report', '全局周报'],
    ],
  )
  assert.equal((await settings.list(workspace)).find(({ name }) => name === 'linked')?.source, 'global')
  assert.deepEqual(
    (await reportState(workspace)).map(({ source, enabled, shadowed }) => [source, enabled, shadowed]),
    [
      ['global', false, true],
      ['workspace', true, undefined],
    ],
  )
  assert.deepEqual(
    (await settings.list(workspace)).find(({ name }) => name === 'summarize')?.plugin,
    'reports',
  )

  await settings.change(current, { name: 'report', enabled: false })
  assert.equal((await reportState(current))[0].enabled, false)
  assert.equal((await reportState(sibling))[0].enabled, true)
  assert.equal((await reportState(defaultWorkspace))[0].enabled, true)

  await settings.change(defaultWorkspace, { name: 'report', enabled: false }, () => [current.id, sibling.id])
  const future = runtime.sessions.get(runtime.createSession())!.workspace!
  assert.equal((await reportState(future))[0].enabled, false)
  assert.equal((await reportState(sibling))[0].enabled, true)
  assert.equal((await reportState(workspace)).find(({ source }) => source === 'workspace')?.enabled, true)
  await settings.change(future, { name: 'report', enabled: true })
  assert.equal((await reportState(future))[0].enabled, true)
  assert.equal((await reportState(defaultWorkspace))[0].enabled, false)

  const workspaceScope = { mode: 'chat', workspaceId: workspace.id, directory: workspace.directory } as const
  const prepared = await settings.catalog.provider.forScope(workspaceScope, '')
  assert.match(prepared?.instructions ?? '', /工作区周报/)
  assert.doesNotMatch(prepared?.instructions ?? '', /全局周报/)
  await settings.change(workspace, { name: 'report', enabled: false })
  const disabled = await settings.catalog.provider.forScope(workspaceScope, '')
  assert.doesNotMatch(disabled?.instructions ?? '', /工作区周报|全局周报/)
  assert.match(disabled?.instructions ?? '', /插件摘要/)
})
