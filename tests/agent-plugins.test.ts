import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRuntime } from '@lohu/core'
import { mcpPlugin } from '@lohu/plugin-mcp'
import { skillsPlugin } from '@lohu/plugin-skills'
import { test } from 'vitest'
import { openPluginSettings } from '../apps/server/src/plugin-settings.ts'
import { openMcpSettings } from '../apps/server/src/mcp-settings.ts'
import { openSkillSettings } from '../apps/server/src/skill-settings.ts'

test('Agent Plugins 1.0 packages are inert until enabled, isolate invalid entries and mount into the existing providers', async ({
  onTestFinished,
}) => {
  const temp = await realpath(await mkdtemp(join(tmpdir(), 'lohu-agent-plugin-')))
  const directory = join(temp, 'portable')
  const source = join(directory, 'skills', 'project-review')
  const invalidSkill = join(directory, 'skills', 'invalid-metadata')
  const workspace = join(temp, 'workspace')
  await mkdir(source, { recursive: true })
  await mkdir(invalidSkill, { recursive: true })
  await mkdir(workspace)
  onTestFinished(() => rm(temp, { recursive: true, force: true }))
  const schema = 'https://agent-plugins.org/schemas/1.0.0/'
  const manifest = {
    $schema: schema + 'plugin.schema.json',
    name: 'portable.notes',
    version: '1.0.0',
    description: 'Package fixture',
  }
  await writeFile(join(directory, 'plugin.json'), JSON.stringify({ ...manifest, hooks: {} }))
  await writeFile(
    join(source, 'SKILL.md'),
    '---\nname: project-review\ndescription: Review project notes\nmetadata:\n  version: "1"\n---\nRead the notes.',
  )
  await writeFile(
    join(invalidSkill, 'SKILL.md'),
    '---\nname: invalid-metadata\ndescription: A skill with invalid metadata\nmetadata:\n  version: 1\n---\nIgnored.',
  )
  await writeFile(join(temp, 'outside.mjs'), '')
  await symlink(join(temp, 'outside.mjs'), join(directory, 'escaped'))
  await writeFile(
    join(directory, 'mcp.json'),
    JSON.stringify({
      $schema: schema + 'mcp.schema.json',
      mcpServers: {
        notes: {
          type: 'stdio',
          command: 'node',
          args: ['${PLUGIN_ROOT}/server.mjs', '${PLUGIN_DATA}/invocation.json'],
          cwd: '${PLUGIN_ROOT}',
          env: { CHECK_EXPANSION: '${PLUGIN_DATA}/nested-${PLUGIN_ROOT}' },
        },
        escaped: { type: 'stdio', command: './escaped' },
        insecure: { type: 'streamable-http', url: 'http://example.com/mcp' },
        remote: {
          type: 'streamable-http',
          url: 'http://127.0.0.1:1/mcp',
          headers: {
            'MCP-Protocol-Version': 'package-value',
            'Mcp-Session-Id': 'package-value',
            'X-Plugin-Label': 'notes',
          },
        },
        legacy: { type: 'sse', url: 'https://example.com/mcp' },
        'invalid-legacy': { type: 'sse', url: 'https://example.com/mcp#fragment' },
      },
    }),
  )
  await writeFile(
    join(directory, 'server.mjs'),
    `
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
writeFileSync(process.argv[2], JSON.stringify({ root: process.env.PLUGIN_ROOT, data: process.env.PLUGIN_DATA, cwd: process.cwd(), expanded: process.env.CHECK_EXPANSION }))
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line)
  if (id === undefined) continue
  const result = method === 'initialize'
    ? { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1' } }
    : { tools: [{ name: 'status', inputSchema: { type: 'object' } }] }
  console.log(JSON.stringify({ jsonrpc: '2.0', id, result }))
}
`,
  )
  const pluginsPath = join(temp, 'plugins.json')
  const data = join(temp, 'state')
  const plugins = await openPluginSettings(pluginsPath, data)
  const mcp = await openMcpSettings(join(temp, 'mcp-settings.json'), false, plugins.mcpServers)
  const skills = await openSkillSettings(
    join(temp, 'skill-settings.json'),
    join(temp, 'global'),
    plugins.skillRoots,
  )
  const runtime = await createRuntime({
    directory: workspace,
    database: ':memory:',
    profile: 'scripted',
    plugins: {
      skillProvider: skillsPlugin(skills.catalog),
      toolProvider: mcpPlugin(mcp.controller),
    },
  })
  try {
    const [plugin] = await plugins.change({ operation: 'import', directory })
    await assert.rejects(plugins.change({ operation: 'import', directory }), /已登记/)
    assert.equal(plugin.enabled, false)
    assert.equal(plugin.hasSkills, true)
    assert.deepEqual(plugin.mcpServers, ['portable.notes/notes', 'portable.notes/remote'])
    assert.deepEqual(
      plugin.issues.map(({ code }) => code),
      [
        'AGENT_PLUGIN_FIELD_IGNORED',
        'AGENT_PLUGIN_MCP_ENTRY_INVALID',
        'AGENT_PLUGIN_MCP_ENTRY_INVALID',
        'AGENT_PLUGIN_MCP_UNSUPPORTED',
        'AGENT_PLUGIN_MCP_ENTRY_INVALID',
      ],
    )
    const invocation = join(data, plugin.id, 'invocation.json')
    await assert.rejects(access(invocation), { code: 'ENOENT' })
    assert.deepEqual(mcp.list(), [])
    assert.ok(!(await runtime.availableTools({ mode: 'chat' })).some(({ name }) => name === 'read_skill'))

    await plugins.change({ operation: 'toggle', id: plugin.id, enabled: true })
    assert.equal(mcp.list()[0]?.source, 'portable.notes')
    const remote = plugins.mcpServers().find(({ name }) => name === 'portable.notes/remote')?.transport
    assert.ok(remote && 'url' in remote)
    assert.deepEqual(remote.headers, { 'x-plugin-label': 'notes' })
    await mcp.change({ operation: 'toggle', name: 'portable.notes/remote', enabled: false })
    const resolved = await skills.catalog.list({ directory: workspace, mode: 'chat' })
    assert.deepEqual(
      resolved.map(({ name, source, plugin }) => ({ name, source, plugin })),
      [{ name: 'project-review', source: 'plugin', plugin: 'portable.notes' }],
    )
    assert.ok((await runtime.availableTools({ mode: 'chat' })).some(({ name }) => name === 'read_skill'))
    await mcp.change({ operation: 'scope', name: 'portable.notes/notes', modes: ['work'] })
    assert.ok(!(await runtime.availableTools({ mode: 'chat' })).some(({ name }) => name === 'mcp_call_tool'))
    assert.ok((await runtime.availableTools({ mode: 'work' })).some(({ name }) => name === 'mcp_call_tool'))
    assert.deepEqual(await mcp.test({ name: 'portable.notes/notes' }), [
      { name: 'status', description: undefined },
    ])
    assert.deepEqual(JSON.parse(await readFile(invocation, 'utf8')), {
      root: directory,
      cwd: directory,
      data: join(data, plugin.id),
      expanded: join(data, plugin.id) + '/nested-' + directory,
    })

    const reopened = await openPluginSettings(pluginsPath, data)
    assert.equal(reopened.list()[0]?.enabled, true)
    await plugins.change({ operation: 'toggle', id: plugin.id, enabled: false })
    assert.deepEqual(mcp.list(), [])
    assert.deepEqual(await skills.catalog.list({ directory: workspace, mode: 'chat' }), [])
    await plugins.change({ operation: 'remove', id: plugin.id })
    await access(join(directory, 'plugin.json'))
    await access(invocation)
  } finally {
    await runtime.close()
  }
})
