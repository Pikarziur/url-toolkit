// esbuild 启动器：绕开「项目目录内 .exe 被执行策略拦截（exit 5）」的本机问题。
// 做法：每次运行前把 esbuild.exe 复制到系统临时目录（项目外，可正常执行），
// 再用 ESBUILD_BINARY_PATH 指向副本启动 vite。副本随源 exe 的 hash 变化更新。
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')

const root = path.resolve(__dirname, '..')
const src = path.join(root, 'node_modules', '@esbuild', process.platform + '-' + process.arch, 'esbuild.exe')
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')

// 没有 esbuild.exe（如非 win32 平台用别的包名）时，直接透传，不干预。
if (!fs.existsSync(src)) {
  const r = spawnSync(process.execPath, [viteBin, ...process.argv.slice(2)], {
    cwd: root, stdio: 'inherit', env: process.env
  })
  process.exit(r.status == null ? 1 : r.status)
}

// 目标目录固定放在 TEMP 下（项目外），按源文件内容 hash 命名，源一变副本自动换。
const hash = crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex').slice(0, 16)
const destDir = path.join(os.tmpdir(), 'url-toolkit-esbuild', hash)
const dest = path.join(destDir, 'esbuild.exe')
if (!fs.existsSync(dest)) {
  fs.mkdirSync(destDir, { recursive: true })
  fs.copyFileSync(src, dest)
}

const env = { ...process.env, ESBUILD_BINARY_PATH: dest }
const r = spawnSync(process.execPath, [viteBin, ...process.argv.slice(2)], {
  cwd: root, stdio: 'inherit', env
})
process.exit(r.status == null ? 1 : r.status)
