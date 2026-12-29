/**
 * Git branch switcher — host half.
 *
 * Exposes a tiny loopback-only JSON API on the shared DSH web server:
 *   GET  /api/git-branch/status?path=<workspace dir>
 *   GET  /api/git-branch/branches?path=<workspace dir>
 *   POST /api/git-branch/switch  { path, branch }
 *
 * Security:
 * - routes are registered through ctx.webServer.register(), whose default
 *   admission policy is `required` (a live authenticated Peer cookie), plus
 *   the server's own Host/Origin source checks;
 * - every requested directory must resolve to a directory inside a workspace
 *   registered in ctx.workspaceRegistry (canonical realpath containment);
 * - git is always spawned with an argument array (never through a shell) and
 *   a branch name is accepted only when it is an existing local ref; switching
 *   uses `git switch --no-guess` without `--force`, so conflicting uncommitted
 *   changes are refused by git itself and the error is shown in the panel.
 *
 * The plugin's only user setting (position) is a top-level volatile Config
 * field: DSH syncs it to the browser face so the chip moves live when the
 * setting is edited in the Plugins page.
 */
import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** Resolve a DSH-hosted package from the running profile (linked plugins have no node_modules of their own). */
function resolveFromProfile(specifier) {
  const candidates = []
  if (typeof process.env.DSH_PROFILE_DIR === 'string' && process.env.DSH_PROFILE_DIR !== '') {
    candidates.push(path.join(process.env.DSH_PROFILE_DIR, 'package.json'))
  }
  const home = process.env.USERPROFILE || process.env.HOME || ''
  if (home !== '') {
    const profilesDir = path.join(home, '.dsh', 'profiles')
    try {
      for (const name of readdirSync(profilesDir)) {
        candidates.push(path.join(profilesDir, name, 'package.json'))
      }
    } catch {
      // No profile directory: fall through to the module's own resolution.
    }
    candidates.push(path.join(profilesDir, 'desktop', 'package.json'))
    candidates.push(path.join(profilesDir, 'default', 'package.json'))
  }
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue
    try {
      return createRequire(candidate).resolve(specifier)
    } catch {
      // try the next profile / fall through to the module's own resolution
    }
  }
  return createRequire(import.meta.url).resolve(specifier)
}

const z = (await import(pathToFileURL(resolveFromProfile('@deepseek-ai/schemastery')).href)).default

/** Live placement preference. Volatile so the browser face receives every edit without a remount. */
export const Config = z.object({
  position: z.union(['above-left', 'above-right', 'inside-left', 'inside-right'])
    .default('above-left')
    .description('分支选择器的显示位置：above-left 输入框上方左侧 / above-right 输入框上方右侧 / inside-left 输入框内工具栏左侧 / inside-right 输入框内工具栏右侧（模型选择器前）')
    .volatile(),
})

/** The web route registry and the workspace registry used for the directory gate. */
export const inject = ['webServer', 'workspaceRegistry']

const ROUTE_PREFIX = '/api/git-branch'
const POSITIONS = ['above-left', 'above-right', 'inside-left', 'inside-right']
const MAX_BODY_BYTES = 16 * 1024
const GIT_TIMEOUT_MS = 15000
const SWITCH_TIMEOUT_MS = 30000

const GIT_BIN_CANDIDATES = [
  process.env.DSH_GIT_BIN,
  'git',
  'C:/Program Files/Git/cmd/git.exe',
  'C:/Program Files/Git/bin/git.exe',
  'C:/Program Files (x86)/Git/cmd/git.exe',
].filter(value => typeof value === 'string' && value !== '')

let preferredGitBin = null

/** Run git once with an explicit argv array; never invokes a shell. */
function runGitWith(bin, cwd, args, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }
    let child
    try {
      child = execFile(bin, ['-c', 'core.quotepath=false', ...args], {
        cwd,
        timeout: timeoutMs,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GIT_PAGER: 'cat',
          GIT_OPTIONAL_LOCKS: '0',
        },
      }, (error, stdout, stderr) => {
        if (error && error.code === 'ENOENT') {
          finish({ ok: false, code: -1, spawnError: error, stdout: '', stderr: String(error.message || error) })
          return
        }
        finish({
          ok: !error,
          code: error && typeof error.code === 'number' ? error.code : (error ? 1 : 0),
          killed: !!(error && error.killed),
          stdout: typeof stdout === 'string' ? stdout : '',
          stderr: typeof stderr === 'string' ? stderr : '',
        })
      })
    } catch (error) {
      finish({ ok: false, code: -1, spawnError: error, stdout: '', stderr: String(error && error.message || error) })
      return
    }
    child.on('error', (error) => {
      finish({ ok: false, code: -1, spawnError: error, stdout: '', stderr: String(error && error.message || error) })
    })
  })
}

/** Run git, falling back through the usual Windows install locations when PATH has no git. */
async function runGit(cwd, args, timeoutMs = GIT_TIMEOUT_MS) {
  const bins = preferredGitBin !== null
    ? [preferredGitBin, ...GIT_BIN_CANDIDATES.filter(bin => bin !== preferredGitBin)]
    : GIT_BIN_CANDIDATES
  let last = null
  for (const bin of bins) {
    const result = await runGitWith(bin, cwd, args, timeoutMs)
    if (result.spawnError) {
      last = result
      continue
    }
    preferredGitBin = bin
    return result
  }
  return last || { ok: false, code: -1, spawnError: new Error('git executable not found'), stdout: '', stderr: 'git executable not found' }
}

/** First non-empty line of git output, bounded for an error message. */
function firstLine(text) {
  const value = String(text || '').trim()
  if (value === '') return ''
  const line = value.split(/\r?\n/).find(entry => entry.trim() !== '') || ''
  const trimmed = line.trim()
  return trimmed.length > 400 ? trimmed.slice(0, 400) + '…' : trimmed
}

/** Human-readable switch failure: drop git's hint boilerplate and bound the text. */
function cleanGitError(result) {
  if (result.killed) return '切换超时（30 秒）'
  if (result.spawnError) return '无法执行 git：' + (result.spawnError.message || '未知错误')
  const raw = [result.stderr || '', result.stdout || ''].join('\n')
  const lines = raw.split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line !== '' && !/^hint:/i.test(line) && !/^For more information/i.test(line))
  const text = lines.join('\n').trim()
  const message = text || 'git switch 失败'
  return message.length > 600 ? message.slice(0, 600) + '…' : message
}

/** Resolve a requested directory only when it is (inside) a registered workspace. */
function workspaceMainDirectory(ctx, workspace) {
  if (!workspace) return ''
  // DSH <= 0.3.x: the workspace record carries its directory directly.
  if (typeof workspace.path === 'string' && workspace.path !== '') return workspace.path
  // DSH 0.4.0+: a workspace owns an environment; its main directory lives there.
  const environments = ctx.workspaceRegistry && ctx.workspaceRegistry.environments
  const environmentId = workspace.defaultEnvironmentId
  if (environments && typeof environments.mainDirectory === 'function'
    && typeof environmentId === 'string' && environmentId !== '') {
    try {
      const directory = environments.mainDirectory(environmentId)
      if (typeof directory === 'string' && directory !== '') return directory
    } catch {
      // an inconsistent or deleted environment cannot host a live session
    }
  }
  return ''
}

function createDirectoryGate(ctx) {
  const normalize = (value) => {
    let resolved = path.resolve(value)
    if (process.platform === 'win32') resolved = resolved.toLowerCase()
    return resolved
  }
  return async function allow(candidate) {
    if (typeof candidate !== 'string' || candidate.trim() === '' || candidate.length > 4096) return null
    let canonical
    try {
      canonical = await realpath(candidate)
    } catch {
      return null
    }
    let workspaces = []
    try {
      workspaces = ctx.workspaceRegistry.list() || []
    } catch {
      return null
    }
    const target = normalize(canonical)
    for (const workspace of workspaces) {
      const mainDirectory = workspaceMainDirectory(ctx, workspace)
      if (mainDirectory === '') continue
      let rootReal = mainDirectory
      try {
        rootReal = await realpath(mainDirectory)
      } catch {
        // a removed workspace directory can no longer host a live session; keep its literal path for containment
      }
      const root = normalize(rootReal)
      if (target === root) return canonical
      const prefix = root.endsWith(path.sep) ? root : root + path.sep
      if (target.startsWith(prefix)) return canonical
    }
    return null
  }
}

/** Current branch / detached HEAD state for a directory. */
async function getStatus(cwd) {
  const sym = await runGit(cwd, ['symbolic-ref', '--short', '-q', 'HEAD'], 8000)
  if (sym.ok) {
    const branch = sym.stdout.trim()
    if (branch !== '') return { isRepo: true, branch, detached: false }
  }
  if (sym.code === 1) {
    const sha = await runGit(cwd, ['rev-parse', '--short', 'HEAD'], 8000)
    if (sha.ok) {
      const head = sha.stdout.trim()
      if (head !== '') return { isRepo: true, branch: head, detached: true }
    }
    // Unborn branch (freshly initialized repository): HEAD names a branch that has no commit yet.
    const unborn = await runGit(cwd, ['symbolic-ref', '--short', 'HEAD'], 8000)
    if (unborn.ok && unborn.stdout.trim() !== '') {
      return { isRepo: true, branch: unborn.stdout.trim(), detached: false }
    }
    return { isRepo: false }
  }
  if (sym.spawnError) {
    return { isRepo: false, error: '无法执行 git：' + (sym.spawnError.message || '未找到 git') }
  }
  if (/not a git repository/i.test(sym.stderr)) return { isRepo: false }
  const detail = firstLine(sym.stderr)
  if (detail !== '') return { isRepo: false, error: detail }
  return { isRepo: false }
}

/** Local branch list with the current branch marked; sorted by recent commit date. */
async function listBranches(cwd) {
  const status = await getStatus(cwd)
  if (!status.isRepo) return { ok: false, error: status.error || '当前目录不是 Git 仓库' }
  const result = await runGit(
    cwd,
    ['for-each-ref', '--sort=-committerdate', '--format=%(refname:lstrip=2)%09%(committerdate:unix)%09%(upstream:short)', 'refs/heads'],
    10000,
  )
  if (!result.ok) return { ok: false, error: firstLine(result.stderr) || '读取分支列表失败' }
  const branches = []
  const seen = new Set()
  for (const line of result.stdout.split(/\r?\n/)) {
    if (line.trim() === '') continue
    const parts = line.split('\t')
    const name = parts[0]
    if (!name) continue
    seen.add(name)
    branches.push({
      name,
      committedAt: Number(parts[1]) || 0,
      upstream: parts[2] || '',
      current: status.detached !== true && name === status.branch,
    })
  }
  if (status.detached !== true && status.branch !== '' && !seen.has(status.branch)) {
    branches.unshift({ name: status.branch, committedAt: 0, upstream: '', current: true })
  }
  return {
    ok: true,
    value: {
      current: status.detached ? '' : status.branch,
      detached: status.detached === true,
      branches,
    },
  }
}

/** Switch to an existing local branch without force; never creates, deletes, or stashes. */
async function switchBranch(cwd, branch) {
  if (typeof branch !== 'string' || branch.length === 0 || branch.length > 255
    || /[\u0000-\u001f\u007f]/.test(branch) || branch.startsWith('-')) {
    return { ok: false, code: 'bad-request', message: '分支名不合法' }
  }
  const status = await getStatus(cwd)
  if (!status.isRepo) return { ok: false, code: 'not-a-repo', message: status.error || '当前目录不是 Git 仓库' }
  if (status.detached !== true && status.branch === branch) return { ok: true, value: { branch } }

  const refs = await runGit(cwd, ['for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads'], 10000)
  if (!refs.ok) return { ok: false, code: 'git-failed', message: firstLine(refs.stderr) || '读取分支列表失败' }
  const names = refs.stdout.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (!names.includes(branch)) {
    return { ok: false, code: 'branch-not-found', message: '本地不存在分支「' + branch + '」' }
  }

  const result = await runGit(cwd, ['switch', '--no-guess', branch], SWITCH_TIMEOUT_MS)
  if (!result.ok) {
    return { ok: false, code: result.killed ? 'timeout' : 'switch-failed', message: cleanGitError(result) }
  }
  return { ok: true, value: { branch } }
}

function fail(code, message) {
  return { ok: false, error: { code, message } }
}

function writeJson(res, status, body) {
  if (res.headersSent) {
    try { res.end() } catch { /* already closed */ }
    return
  }
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
  })
  res.end(payload)
}

/** Read and parse a bounded JSON request body. */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    req.on('data', (chunk) => {
      if (settled) return
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      size += buffer.length
      if (size > MAX_BODY_BYTES) {
        settled = true
        reject(new Error('body too large'))
        return
      }
      chunks.push(buffer)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim()
        resolve(text === '' ? {} : JSON.parse(text))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', (error) => {
      if (settled) return
      settled = true
      reject(error)
    })
  })
}

function createHandler(ctx) {
  const allow = createDirectoryGate(ctx)
  return async function handler(req, res) {
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      const pathname = url.pathname
      if (req.method === 'GET' && pathname === ROUTE_PREFIX + '/status') {
        const dir = await allow(url.searchParams.get('path'))
        if (dir === null) return writeJson(res, 403, fail('workspace-not-allowed', '该目录不是已注册的工作区（或不存在）'))
        return writeJson(res, 200, { ok: true, value: await getStatus(dir) })
      }
      if (req.method === 'GET' && pathname === ROUTE_PREFIX + '/branches') {
        const dir = await allow(url.searchParams.get('path'))
        if (dir === null) return writeJson(res, 403, fail('workspace-not-allowed', '该目录不是已注册的工作区（或不存在）'))
        const result = await listBranches(dir)
        if (!result.ok) return writeJson(res, 200, fail('git-failed', result.error))
        return writeJson(res, 200, { ok: true, value: result.value })
      }
      if (req.method === 'POST' && pathname === ROUTE_PREFIX + '/switch') {
        let body
        try {
          body = await readJsonBody(req)
        } catch {
          return writeJson(res, 400, fail('bad-request', '请求体不是合法 JSON'))
        }
        const dir = await allow(body && body.path)
        if (dir === null) return writeJson(res, 403, fail('workspace-not-allowed', '该目录不是已注册的工作区（或不存在）'))
        const result = await switchBranch(dir, body && body.branch)
        if (!result.ok) return writeJson(res, 200, fail(result.code || 'switch-failed', result.message || '切换分支失败'))
        return writeJson(res, 200, { ok: true, value: result.value })
      }
      if (req.method === 'POST' && pathname === ROUTE_PREFIX + '/config') {
        let body
        try {
          body = await readJsonBody(req)
        } catch {
          return writeJson(res, 400, fail('bad-request', '请求体不是合法 JSON'))
        }
        const position = body && body.position
        if (!POSITIONS.includes(position)) {
          return writeJson(res, 400, fail('bad-request', 'position 取值不合法'))
        }
        const entry = ctx.fiber && ctx.fiber.entry
        const editor = typeof ctx.get === 'function' ? ctx.get('configEditor') : undefined
        if (!entry || !editor || typeof editor.edit !== 'function') {
          return writeJson(res, 200, fail('config-unavailable', '当前 profile 不支持保存配置（configEditor 不可用）'))
        }
        try {
          await editor.edit(entry, current => ({
            ...(current && typeof current === 'object' ? current : {}),
            position,
          }))
          return writeJson(res, 200, { ok: true, value: { position } })
        } catch (error) {
          return writeJson(res, 200, fail('save-failed', String(error && error.message || error)))
        }
      }
      if (pathname === ROUTE_PREFIX + '/status' || pathname === ROUTE_PREFIX + '/branches'
        || pathname === ROUTE_PREFIX + '/switch' || pathname === ROUTE_PREFIX + '/config') {
        res.setHeader('allow', pathname === ROUTE_PREFIX + '/status' || pathname === ROUTE_PREFIX + '/branches' ? 'GET' : 'POST')
        return writeJson(res, 405, fail('method-not-allowed', '不支持的请求方法'))
      }
      return writeJson(res, 404, fail('not-found', '未知接口'))
    } catch (error) {
      return writeJson(res, 500, fail('internal', String(error && error.message || error)))
    }
  }
}

/** Register the /api/git-branch/* routes; the disposer removes them when the plugin unloads. */
export function apply(ctx) {
  const handler = createHandler(ctx)
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    handler,
  }), 'git-branch-switcher: routes')
}

/** Exported for the standalone self-test; not part of the plugin surface. */
export const __test = { getStatus, listBranches, switchBranch, cleanGitError }
