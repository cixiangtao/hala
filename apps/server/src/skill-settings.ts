import { LocalizedError, type Workspace } from '@hala/protocol'
import { createSkillCatalog, type SkillRoot } from '@hala/plugin-skills'
import { extensionStore, readExtensionSettings } from './extension-store.ts'

type Preferences = Record<string, string[]>

/** Persists per-workspace skill visibility and shares discovery with the model runtime. */
export async function openSkillSettings(
  path: string,
  directory: string,
  external?: () => readonly SkillRoot[],
) {
  const current = await readExtensionSettings(path)
  const disabled =
    current && typeof current === 'object' && 'disabled' in current ? current.disabled : undefined
  const preferences: Preferences = {}
  if (disabled && typeof disabled === 'object' && !Array.isArray(disabled)) {
    for (const [id, list] of Object.entries(disabled)) {
      if (Array.isArray(list) && list.every((name): name is string => typeof name === 'string'))
        preferences[id] = list
    }
  }
  const store = extensionStore(path, { disabled: preferences })
  const catalog = createSkillCatalog(
    directory,
    (scope) => new Set(store.read().disabled[scope.workspaceParentId ?? scope.workspaceId ?? '']),
    external,
  )
  const forWorkspace = (workspace: Workspace) => ({
    mode: 'chat' as const,
    workspaceId: workspace.id,
    workspaceParentId: workspace.parentId,
    directory: workspace.directory,
  })
  return {
    catalog,
    list: (workspace: Workspace) => catalog.list(forWorkspace(workspace)),
    async change(workspace: Workspace, body: unknown) {
      if (
        !body ||
        typeof body !== 'object' ||
        !('name' in body) ||
        typeof body.name !== 'string' ||
        !('enabled' in body) ||
        typeof body.enabled !== 'boolean'
      )
        throw new LocalizedError({ code: 'INVALID_SKILL_SETTING' })
      const { name, enabled } = body
      if (!(await catalog.list(forWorkspace(workspace))).some((skill) => skill.name === name))
        throw new LocalizedError({ code: 'SKILL_NOT_FOUND' })
      await store.update(({ disabled }) => {
        const owner = workspace.parentId ?? workspace.id
        const names = new Set(disabled[owner])
        if (enabled) names.delete(name)
        else names.add(name)
        return { disabled: { ...disabled, [owner]: [...names] } }
      })
      return catalog.list(forWorkspace(workspace))
    },
  }
}

export type SkillSettings = Awaited<ReturnType<typeof openSkillSettings>>
