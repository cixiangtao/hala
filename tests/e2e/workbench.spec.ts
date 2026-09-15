import { test, expect } from '@playwright/test'
import type { ModelSettings, ModelSettingsUpdate } from '@hala/protocol'

test('运行、回看、切换会话及刷新', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '今天想做什么？' })).toBeVisible()
  await expect(page.getByRole('complementary', { name: '运行详情' })).toHaveCount(0)
  await page.getByRole('button', { name: '查看启动方式' }).click()
  await expect(page.locator('main').getByText('node index.mjs', { exact: true })).toBeVisible()
  const first = page.url()
  const inspect = page.getByRole('button', { name: '查看 2 次工具调用' })
  const details = page.getByRole('complementary', { name: '运行详情' })
  await expect(details).toHaveCount(0)
  await inspect.click()
  await expect(inspect).toHaveAttribute('aria-expanded', 'true')
  await expect(details.getByText('返回最终回答')).toBeVisible()
  await details.getByRole('button', { name: /read_file/ }).click()
  await expect(details.getByText('# Field Notes', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '关闭运行详情' }).click()
  await expect(details).toHaveCount(0)
  await page.getByRole('button', { name: '收起会话导航' }).click()
  await expect(page.getByRole('navigation', { name: '会话记录' })).toBeHidden()
  await page.getByRole('button', { name: '打开会话导航' }).click()
  await page.getByRole('button', { name: '新建会话', exact: true }).click()
  await page.getByRole('textbox', { name: '任务内容' }).fill('读取不存在的文件')
  await page.getByRole('button', { name: '发送任务' }).click()
  await expect(page.getByText('工具错误：找不到指定路径', { exact: true }).first()).toBeVisible()
  await page.getByRole('searchbox', { name: '搜索会话' }).fill('怎么启动')
  await page.getByRole('button', { name: '这个项目怎么启动？', exact: true }).first().click()
  await expect(page).toHaveURL(first)
  await page.reload()
  await expect(page.locator('main').getByText('node index.mjs', { exact: true })).toBeVisible()
  await expect(details).toHaveCount(0)
  await page.getByRole('button', { name: '打开运行详情' }).click()
  await details.getByRole('button', { name: '可用工具', exact: true }).click()
  await expect(details.getByText('search_text', { exact: true })).toBeVisible()
  await inspect.click()
  await expect(details.getByText('返回最终回答')).toBeVisible()
})
test('手机独立面板、主题与键盘退出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: '打开会话导航' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: '切换主题' }).click()
  await expect(page.locator('[data-hala-theme]')).toHaveAttribute('data-hala-theme', 'dark')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('textbox', { name: '任务内容' }).fill('读取 README 并说明启动命令')
  await page.getByRole('button', { name: '发送任务' }).click()
  await page.getByRole('button', { name: '查看 2 次工具调用' }).click()
  const details = page.getByRole('dialog', { name: '运行详情' })
  await expect(details.getByText('返回最终回答')).toBeVisible()
  await details.getByRole('button', { name: /list_files/ }).click()
  await details.getByRole('button', { name: /read_file/ }).click()
  await page.setViewportSize({ width: 390, height: 560 })
  const scrolled = await details.evaluate((panel) => {
    panel.scrollTop = panel.scrollHeight
    return panel.scrollTop
  })
  expect(scrolled).toBeGreaterThan(0)
  await expect(details.getByRole('button', { name: '关闭', exact: true })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '打开运行详情' })).toBeFocused()
  await page.reload()
  await expect(page.locator('[data-hala-theme]')).toHaveAttribute('data-hala-theme', 'dark')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('在手机上测试并保存模型，重新打开时密钥输入为空', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  let saved: ModelSettings = { provider: 'openai', model: '', enabled: false, hasApiKey: false }
  await page.route('**/api/model-settings**', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: saved })
    const draft = request.postDataJSON() as ModelSettingsUpdate
    if (request.url().endsWith('/test')) {
      if (draft.apiKey === 'test-invalid') {
        return route.fulfill({ status: 400, json: { error: '请检查 API Key。' } })
      }
      return route.fulfill({ json: { ok: true } })
    }
    saved = {
      ...saved,
      model: draft.model,
      enabled: draft.enabled,
      hasApiKey: Boolean(draft.apiKey || saved.hasApiKey),
    }
    return route.fulfill({
      json: {
        profile: saved.enabled ? 'model' : 'scripted',
        model: saved.enabled ? saved.model : undefined,
        workspace: 'notes',
        tools: [],
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '模型设置' }).click()
  const settings = page.getByRole('dialog', { name: '模型设置' })
  await expect(settings.getByRole('button', { name: '保存设置' })).toBeDisabled()
  const enabled = settings.getByRole('checkbox', { name: '新任务使用 OpenAI' })
  await expect(enabled).not.toBeChecked()
  await settings.getByLabel('模型 ID').fill('fixture-browser')
  await settings.getByLabel('API Key').fill('test-invalid')
  await settings.getByRole('button', { name: '测试连接' }).click()
  await expect(settings.getByRole('alert')).toHaveText('请检查 API Key。')
  await settings.getByLabel('API Key').fill('test-valid')
  await settings.getByRole('button', { name: '测试连接' }).click()
  await expect(settings.getByText('连接成功，可以访问该模型。')).toBeVisible()
  await enabled.check()
  await settings.getByRole('button', { name: '保存设置' }).click()
  await expect(settings).toHaveCount(0)
  await expect(page.locator('main').getByText('fixture-browser', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '模型设置' }).click()
  await expect(settings.getByLabel('API Key')).toHaveValue('')
  await expect(settings.getByPlaceholder('已保存，留空沿用')).toBeVisible()
  await enabled.uncheck()
  await settings.getByRole('button', { name: '保存设置' }).click()
  await expect(page.getByText('本地测试模式', { exact: true })).toBeVisible()
})
