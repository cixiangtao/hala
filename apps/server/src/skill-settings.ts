import { LocalizedError, type Workspace } from '@lohu/protocol'
import { createSkillCatalog, type SkillRoot } from '@lohu/plugin-skills'
import { extensionStore, readExtensionSettings } from './extension-store.ts'

type Preferences = Record<string, string[]>

function disabledFor(preferences: Preferences, id?: string, parentId?: string) {
  return preferences[id ?? ''] ?? preferences[parentId ?? ''] ?? []
}

/** Persists per-workspace skill visibility and shares discovery with the model runtime. */
export async function openSkillSettings(
  path: string,
  directories: string | readonly string[],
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
    directories,
    (scope) => new Set(disabledFor(store.read().disabled, scope.workspaceId, scope.workspaceParentId)),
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
    async change(workspace: Workspace, body: unknown, children: () => readonly string[] = () => []) {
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
        const original = disabledFor(disabled, workspace.id, workspace.parentId)
        const next = { ...disabled }
        // A change to the default folder's preferences applies to future workspaces only.
        for (const child of children()) next[child] ??= original
        const names = new Set(original)
        if (enabled) names.delete(name)
        else names.add(name)
        next[workspace.id] = [...names]
        return { disabled: next }
      })
      return catalog.list(forWorkspace(workspace))
    },
  }
}

export type SkillSettings = Awaited<ReturnType<typeof openSkillSettings>>
