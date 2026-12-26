<template>
  <div class="hp">
    <div class="hp-inner">
      <!-- 顶部资料栏（对应截图顶部：去掉粉丝数与关注按钮） -->
      <div class="hp-profile">
        <div class="hp-avatar"><img :src="baseUrl + 'avatar.jpg'" alt="" /></div>
        <div class="hp-name">{{ config.title }}</div>
        <div class="hp-actions">
          <button class="hp-express" @click="$emit('go-tools')">📦 快递</button>
          <button class="hp-gear" :class="{ on: editing }" title="设置" @click="onGearClick">⚙️</button>
        </div>
      </div>

      <!-- 编辑模式工具条 -->
      <div v-if="editing" class="hp-editbar">
        <div class="hp-editbar-btns">
          <button class="hp-addmod-btn" @click="addTextModule()">＋ 添加文字</button>
          <button class="hp-addmod-btn" @click="pickModuleImage()">＋ 添加图片</button>
          <button class="hp-draw-btn" :class="{ on: drawMode }" @click="toggleDrawMode">
            {{ drawMode ? '✏️ 画热区中' : '＋ 添加热区' }}
          </button>
          <button class="hp-cancel-btn" @click="cancelEdit">✕ 取消</button>
          <button @click="finishEdit">✓ 完成</button>
        </div>
        <div class="hp-editbar-btns">
          <button class="hp-export-btn" @click="exportLinks">⬇ 导出链接</button>
          <div class="hp-proto-wrap">
            <button class="hp-proto-btn" @click="protoMenuOpen = !protoMenuOpen">🔄 协议</button>
            <div v-if="protoMenuOpen" class="hp-proto-menu">
              <button v-for="p in ['taobao', 'https', 'http']" :key="p" @click="switchProtocol(p)">{{ p }}://</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 模块列表 -->
      <div v-for="(mod, mi) in config.modules" :key="mod.id" class="hp-modrow">
        <div v-if="editing" class="hp-modtools">
          <button class="hp-modtool hp-modtool-drag" title="按住上下拖动调整模块顺序" @pointerdown.stop="onModDragDown($event, mi)" @pointermove.stop="onModDragMove" @pointerup.stop="onModDragUp" @pointercancel.stop="onModDragUp">⋮⋮</button>
          <button class="hp-modtool" title="上移" :disabled="mi === 0" @click.stop="move(mi, -1)">↑</button>
          <button class="hp-modtool" title="下移" :disabled="mi === config.modules.length - 1" @click.stop="move(mi, 1)">↓</button>
          <button class="hp-modtool hp-modtool-del" title="删除模块" @click.stop="removeModule(mi)">×</button>
        </div>
        <div
          class="hp-module"
          :data-mi="mi"
          :class="{ 'mod-active': editing && activeModule === mi }"
          @click="onCanvasModuleClick(mi)"
        >
        <div
          class="hp-canvas"
          :data-mi="mi"
          :class="{ editing, 'draw-mode': drawMode && mod.type !== 'text' }"
          @pointerdown="onCanvasDown($event, mi)"
          @pointermove="onCanvasMove"
          @pointerup="onCanvasUp"
          @pointercancel="onCanvasUp"
        >
          <div v-if="mod.type === 'text'" class="hp-textbox">
            <textarea
              v-if="editing"
              v-model="mod.text"
              class="hp-textarea"
              rows="3"
              placeholder="在这里输入文字"
              @pointerdown.stop
              @click.stop
              @focus="onTextFocus(mi)"
              @input="saveLocal"
            ></textarea>
            <div v-else class="hp-textcontent">{{ mod.text }}</div>
          </div>
          <img v-else :src="mod.image" class="hp-img" draggable="false" alt="" />
          <div
            v-for="(h, hi) in mod.hotspots"
            :key="h.id"
            class="hp-hot"
            :data-mi="mi"
            :data-hi="hi"
            :class="{ editing, active: editing && activeModule === mi && activeHot === hi, 'hp-hot-fixed': mod.type === 'text' }"
            :style="hotStyle(h)"
            @click.stop="onHotClick(mi, hi)"
          >
            <template v-if="editing && mod.type !== 'text'">
              <span class="hp-hot-no" :title="'按住拖动可移动 · ' + (h.label || '热区' + (hi + 1))" @pointerdown.stop="onHotDown($event, mi, hi)">{{ h.label || (hi + 1) }}</span>
              <button class="hp-hot-tool hp-hot-rename" title="改名" @pointerdown.stop @click.stop="renameHot(mi, hi)">✎</button>
              <button class="hp-hot-tool hp-hot-del" title="删除热区" @pointerdown.stop @click.stop="deleteHotAtModule(mi, hi)">×</button>
              <span class="hp-hot-resize" title="拖动缩放" @pointerdown.stop="onHotDown($event, mi, hi)"></span>
            </template>
          </div>
          <div v-if="draft && draft.mi === mi && mod.type !== 'text'" class="hp-hot hp-draft" :style="draftStyle"></div>
        </div>
      </div>
      </div>

      <!-- 空状态（新增模块按钮已移入右侧面板） -->
      <div v-if="!config.modules.length" class="hp-empty">
        还没有图片模块。<br />点右上角 ⚙️ 输入密码进入编辑模式，用右侧面板添加。
      </div>
    </div>

    <!-- 密码弹窗 -->
    <div v-if="pwdVisible" class="hp-mask" @click.self="pwdVisible = false">
      <div class="hp-dialog">
        <h3>设置</h3>
        <label>密码</label>
        <input v-model="pwdInput" type="password" placeholder="请输入密码" @keyup.enter="submitPwd" />
        <p v-if="pwdErr" class="hp-err">密码错误，请重试</p>
        <div class="hp-dialog-btns">
          <button @click="pwdVisible = false">取消</button>
          <button class="primary" @click="submitPwd">确定</button>
        </div>
      </div>
    </div>

    <!-- 编辑模式：右侧可拖动工具面板 -->
    <div
      v-if="editing"
      class="hp-panel"
      :style="{ left: panelX + 'px', top: panelY + 'px' }"
      @pointerdown="onPanelDown"
      @pointermove="onPanelMove"
      @pointerup="onPanelUp"
      @pointercancel="onPanelUp"
    >
      <!-- 拖动条 -->
      <div class="hp-panel-bar">
        <span class="hp-grip">⋮⋮</span>
        <span class="hp-panel-title">编辑工具</span>
        <button class="hp-panel-save" title="保存并继续编辑" @click.stop="saveEdit">💾 保存</button>
        <button class="hp-panel-close" title="收起" @click.stop="panelFold = !panelFold">{{ panelFold ? '▸' : '▾' }}</button>
      </div>

      <div v-if="!panelFold" ref="panelBodyRef" class="hp-panel-body">
        <!-- 模块管理 -->
        <p class="hp-sec-label">图片模块</p>
        <div v-for="(mod, mi) in config.modules" :key="mod.id" class="hp-prow" :data-mi="mi" :class="{ sel: activeModule === mi }" @click="selectModule(mi)">
          <span class="hp-pidx">{{ mi + 1 }}</span>
          <span class="hp-pname">{{ mod.type === 'text' ? '[文] ' : '' }}模块{{ mi + 1 }} · {{ mod.hotspots.length }}热区</span>
          <span class="hp-pbtns">
            <button :disabled="mi === 0" title="上移" @click.stop="move(mi, -1)">↑</button>
            <button :disabled="mi === config.modules.length - 1" title="下移" @click.stop="move(mi, 1)">↓</button>
            <button v-if="mod.type !== 'text'" title="换图" @click.stop="replaceImage(mi)">换</button>
            <button class="danger" title="删除模块" @click.stop="removeModule(mi)">×</button>
          </span>
        </div>
        <button class="hp-padd" @click="pickModuleImage()">＋ 添加图片模块</button>

        <!-- 热区管理：名称直接在行里改，点左侧数字就地展开填链接 -->
        <p class="hp-sec-label">热区</p>
        <div v-if="activeModule < 0 || activeModule >= config.modules.length" class="hp-pempty">先选中一个模块</div>
        <template v-else>
          <div v-for="(h, hi) in config.modules[activeModule].hotspots" :key="h.id" class="hp-hotrow" :data-hi="hi" :class="{ sel: activeHot === hi }">
            <div class="hp-hotline" @click="selectHot(hi)">
              <button class="hp-pidx hp-pidx-btn" :title="activeHot === hi ? '收起链接' : '展开填链接'" @click.stop="toggleHotExpand(hi)">{{ activeHot === hi ? '▾' : hi + 1 }}</button>
              <input class="hp-hotname" v-model="h.label" :placeholder="'热区' + (hi + 1)" @click.stop="selectHot(hi)" @focus="selectHot(hi)" @input="saveLocal" />
              <button v-if="config.modules[activeModule].type !== 'text'" class="hp-pdel" title="删除热区" @click.stop="deleteHotAt(hi)">×</button>
            </div>
            <div v-if="activeHot === hi" class="hp-hotexpand">
              <label>跳转链接</label>
              <input v-model="h.url" placeholder="https://... 或 taobao://..." @input="saveLocal" />
            </div>
          </div>
          <div v-if="!config.modules[activeModule].hotspots.length" class="hp-pempty">该模块还没有热区</div>
        </template>
      </div>
    </div>

    <transition name="hp-fade">
      <div v-if="tip" class="hp-tip">{{ tip }}</div>
    </transition>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue'

const STORE_KEY = 'home-hotspots-v1'
const API_CONFIG = '/api/home-config'   // 主页配置接口：GET 公开读 / POST 密码写
const API_IMAGE = '/api/home-image'     // 图片接口：GET 公开读（长缓存）/ POST 密码写
let editPwd = ''                        // 仅存于内存，用于本次编辑保存时提交校验，不落盘

const config = reactive({ title: '薯仔仔', modules: [] })
const editing = ref(false)
const pwdVisible = ref(false)
const pwdInput = ref('')
const pwdErr = ref(false)
const draft = ref(null)
const drawMode = ref(false)   // 「添加热区」开关：开启时锁滚动、可画框；关闭时页面自由滑动
const protoMenuOpen = ref(false)  // 协议切换小菜单的展开状态
const baseUrl = import.meta.env.BASE_URL
const tip = ref('')
let drag = null          // 画新框 / 移动热区 / 缩放热区 的拖拽状态
let modDrag = null       // 按住模块左侧拖拽柄调整模块顺序
let tipTimer = null
let editSnapshot = null  // 进入编辑模式时的配置快照，用于「取消」回滚

// 右侧面板状态
const activeModule = ref(0)
const activeHot = ref(-1)
const panelX = ref(0)
const panelY = ref(90)
const panelFold = ref(false)
const panelBodyRef = ref(null)
let panelDrag = null

function showTip(msg) {
  tip.value = msg
  clearTimeout(tipTimer)
  tipTimer = setTimeout(() => { tip.value = '' }, 2200)
}

// 本地缓存：仅作离线/接口失败时兜底，不作为权威数据源
function saveLocal() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(config)) } catch (e) { /* 忽略，云端才是权威 */ }
}

// ---------- 图片外置：dataURL → 独立图片 URL ----------
// 按图片内容算 SHA-256（取前 16 位当 id）。内容变 → id 变 → URL 变 → 旧缓存自动失效。
async function hashDataUrl(dataUrl) {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const toId = (bytes) => {
    const digest = new Uint8Array(bytes)
    return Array.from(digest).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
  }
  // 优先用 Web Crypto（https / localhost 可用）
  try {
    if (globalThis.crypto && crypto.subtle) {
      const bin = atob(base64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      return toId(await crypto.subtle.digest('SHA-256', bytes))
    }
  } catch (e) { /* 落到底部兜底 */ }
  // 兜底：非安全上下文（http 局域网）没有 crypto.subtle 时用稳定字符串 hash
  let h1 = 0x811c9dc5, h2 = 0x01000193
  for (let i = 0; i < base64.length; i++) {
    const c = base64.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = (Math.imul(h2 + c, 0x85ebca6b) ^ (h2 >>> 13)) >>> 0
  }
  return ('img' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 24)
}

// 把一张 dataURL 图片上传到 KV，返回独立 URL
async function uploadDataUrlImage(dataUrl) {
  const id = await hashDataUrl(dataUrl)
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const resp = await fetch(API_IMAGE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + editPwd },
    body: JSON.stringify({ id, data: base64 })
  })
  const data = await resp.json().catch(() => ({}))
  if (!resp.ok || !data.ok) throw new Error(data.error || resp.status)
  return '/api/home-image?id=' + id
}

// 发布到服务器（所有人打开都会看到这份）
// 发布前先把所有 dataURL 图片传成独立 URL，让配置 JSON 从几百 KB 缩到几 KB。
async function save() {
  saveLocal()
  // 1) 图片外置：编辑期间新加的图、以及旧配置里遗留的 dataURL，都在这一步转成 URL
  let uploaded = 0
  try {
    for (const mod of config.modules) {
      if (typeof mod.image === 'string' && mod.image.startsWith('data:')) {
        showTip('正在上传图片 ' + (uploaded + 1) + '/' + config.modules.length + '...')
        mod.image = await uploadDataUrlImage(mod.image)
        uploaded++
      }
    }
  } catch (e) {
    showTip('图片上传失败：' + (e.message || '') + '（改动已存本地，未发布）')
    return false
  }
  if (uploaded) saveLocal()   // 缓存也换成 URL 版，避免本地 localStorage 被大图撑爆

  // 2) 提交瘦身后的配置
  try {
    const resp = await fetch(API_CONFIG, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + editPwd },
      body: JSON.stringify({ config: JSON.parse(JSON.stringify(config)) })
    })
    const data = await resp.json()
    if (!resp.ok || !data.ok) {
      showTip('保存到服务器失败：' + (data.error || resp.status) + '（已存本地）')
      return false
    }
    return true
  } catch (e) {
    showTip('连接服务器失败，已存本地：' + (e.message || ''))
    return false
  }
}

// 读取：服务端为准；服务端未发布过（config 为 null）或不可达时回退本地缓存
async function load() {
  let fromServer = false
  try {
    const resp = await fetch(API_CONFIG, { cache: 'no-store' })
    const data = await resp.json()
    if (data.ok && data.config && Array.isArray(data.config.modules)) {
      config.modules = data.config.modules
      if (data.config.title) config.title = data.config.title
      saveLocal()   // 写回本地缓存：访客打开过就有副本，KV 超额/断网时可回退，不至于白屏
      fromServer = true
      return
    }
  } catch (e) {
    console.warn('服务器配置读取失败，回退本地缓存', e)
  }
  if (fromServer) return
  // 服务端还没发布过 → 用本地旧配置（平滑迁移：进编辑点「完成」即可发布上去）
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return
    const data = JSON.parse(raw)
    if (data && Array.isArray(data.modules)) {
      config.modules = data.modules
      if (data.title) config.title = data.title
    }
  } catch (e) {
    console.warn('本地配置读取失败', e)
  }
}
onMounted(load)

// ---------- 设置入口 ----------
function onGearClick() {
  if (editing.value) { finishEdit(); return }
  pwdInput.value = ''
  pwdErr.value = false
  pwdVisible.value = true
}
async function submitPwd() {
  // 密码发到服务端校验（前端代码里没有密码，别人查源码看不到）
  let ok = false
  try {
    const resp = await fetch(API_CONFIG, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pwdInput.value },
      body: JSON.stringify({ verify: true })
    })
    const data = await resp.json()
    ok = resp.ok && data.ok
  } catch (e) {
    showTip('连接服务器失败，请检查网络后重试')
    return
  }
  if (!ok) { pwdErr.value = true; return }

  editPwd = pwdInput.value   // 仅内存暂存，编辑期间用
  editing.value = true
  pwdVisible.value = false
  panelX.value = Math.max(4, window.innerWidth - 316)
  panelY.value = 90
  panelFold.value = false
  activeModule.value = 0
  activeHot.value = -1
  drawMode.value = false
  protoMenuOpen.value = false
  // 进入编辑时存一份快照，「取消」时恢复到这份（服务器不会被改动）
  editSnapshot = JSON.stringify(config)
  showTip('已进入编辑模式')
}
async function saveEdit() {
  // 面板置顶「保存」：发布到服务器但保持编辑模式
  showTip('正在保存...')
  const ok = await save()
  if (ok) {
    editSnapshot = JSON.stringify(config)   // 以已保存版本作为「取消」的回滚基线
    showTip('已保存，所有人打开都能看到')
  } else {
    showTip('保存失败（改动仅存本地，可再点保存重试）')
  }
}
async function finishEdit() {
  // 点「完成」把本次所有改动发布到服务器，并退出编辑模式
  showTip('正在发布...')
  const ok = await save()
  editing.value = false
  drawMode.value = false
  draft.value = null
  editSnapshot = null
  editPwd = ''
  showTip(ok ? '已发布，所有人打开都能看到' : '已退出，但发布失败（改动仅存本地）')
}
function cancelEdit() {
  if (!confirm('确定取消本次修改？本次新增/删除/改名都不会保存。')) return
  try {
    const snap = JSON.parse(editSnapshot)
    config.title = snap.title || '薯仔仔'
    config.modules = Array.isArray(snap.modules) ? snap.modules : []
  } catch (e) {
    console.warn('取消编辑回滚失败', e)
  }
  activeModule.value = 0
  activeHot.value = -1
  editing.value = false
  drawMode.value = false
  draft.value = null
  editSnapshot = null
  editPwd = ''
  saveLocal()   // 只覆盖本地缓存，服务器上的正式配置不受影响
  showTip('已取消本次修改，未发布')
}
function toggleDrawMode() {
  drawMode.value = !drawMode.value
  draft.value = null
  if (drawMode.value) showTip('画热区模式：在图上拖拽即可划分热区')
  else showTip('已退出画热区模式，页面可自由滑动')
}

// ---------- 一键切换所有热区链接的协议（taobao/https/http）----------
function switchProtocol(proto) {
  protoMenuOpen.value = false
  const re = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//   // 匹配任意 scheme:// 前缀
  let changed = 0
  config.modules.forEach(mod => {
    (mod.hotspots || []).forEach(h => {
      const u = (h.url || '').trim()
      if (!u || /^javascript:/i.test(u)) return   // 空链接、危险协议跳过
      h.url = proto + '://' + u.replace(re, '')
      changed++
    })
  })
  saveLocal()   // 只存本地草稿，点「完成」才发布
  showTip(changed ? ('已把 ' + changed + ' 条链接切换为 ' + proto + '://') : '还没有可切换的链接')
}

// ---------- 一键导出所有热区链接为 TXT ----------
function exportLinks() {
  // 生成时间用于文件名，避免多次导出互相覆盖
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  const stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes())

  const lines = []
  lines.push('薯仔仔 · 链接清单')
  lines.push('导出时间：' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()))
  lines.push('========================')

  let count = 0
  config.modules.forEach((mod, mi) => {
    const hotspots = (mod.hotspots || []).filter(h => h && h.url && h.url.trim())
    if (!hotspots.length) return
    lines.push('')
    lines.push('【模块 ' + (mi + 1) + '】')
    hotspots.forEach(h => {
      const name = (h.label || '').trim()
      const url = h.url.trim()
      // 有名字就「名字 → 链接」一一对应；没名字只写链接
      lines.push(name ? (name + ' -> ' + url) : url)
      count++
    })
  })

  if (!count) {
    showTip('还没有可导出的链接，请先给热区填链接')
    return
  }

  // BOM 让 Windows 记事本正确识别 UTF-8 中文；\r\n 兼容各平台换行
  const text = '\ufeff' + lines.join('\r\n')
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = '薯仔仔-链接清单-' + stamp + '.txt'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  showTip('已导出 ' + count + ' 条链接到下载目录')
}

// ---------- 图片：上传 / 压缩 / 模块操作 ----------
function compressImage(file, maxW = 1080, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const img = new Image()
      img.onerror = reject
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width)
        const w = Math.round(img.width * scale)
        const h = Math.round(img.height * scale)
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        canvas.getContext('2d').drawImage(img, 0, 0, w, h)
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', quality), w, h })
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

function pickModuleImage(replaceIdx = -1) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = async () => {
    const file = input.files && input.files[0]
    if (!file) return
    try {
      const { dataUrl, w, h } = await compressImage(file)
      if (replaceIdx >= 0) {
        const mod = config.modules[replaceIdx]
        mod.image = dataUrl
        mod.naturalW = w
        mod.naturalH = h
        // 默认保留热区（坐标是百分比，换图后仍按相对位置覆盖）
        showTip('图片已替换，热区已保留')
      } else {
        config.modules.push({
          id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          image: dataUrl,
          naturalW: w,
          naturalH: h,
          hotspots: []
        })
        showTip('图片模块已添加')
      }
      saveLocal()
    } catch (e) {
      showTip('图片读取失败，请换一张试试')
    }
  }
  input.click()
}
function addTextModule() {
  config.modules.push({
    id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    type: 'text',
    text: '在这里输入文字',
    hotspots: [{
      id: 'h_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      x: 0, y: 0, w: 100, h: 100, label: '', url: ''
    }]
  })
  activeModule.value = config.modules.length - 1
  activeHot.value = -1
  saveLocal()
  scrollCanvasModuleIntoView(activeModule.value)
  showTip('文字模块已添加，点文字即可输入内容，右侧可填跳转链接')
}
function replaceImage(mi) { pickModuleImage(mi) }

function removeModule(mi) {
  if (!confirm('确定删除这个模块及其所有热区？')) return
  config.modules.splice(mi, 1)
  saveLocal()
}
function move(mi, dir) {
  const j = mi + dir
  if (j < 0 || j >= config.modules.length) return
  const arr = config.modules
  const tmp = arr[mi]
  arr[mi] = arr[j]
  arr[j] = tmp
  saveLocal()
}

// ---------- 按住左侧拖拽柄上下调整模块顺序 ----------
function onModDragDown(e, mi) {
  if (!editing.value) return
  e.stopPropagation()
  modDrag = { id: config.modules[mi].id }
  if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId)
}
function onModDragMove(e) {
  if (!modDrag) return
  e.stopPropagation()
  const cur = config.modules.findIndex(m => m.id === modDrag.id)
  if (cur < 0) return
  const rows = document.querySelectorAll('.hp-modrow')
  // 越过相邻行中线才交换一格，一次 move 最多换一格，避免来回抖动
  if (cur > 0 && rows[cur - 1]) {
    const r = rows[cur - 1].getBoundingClientRect()
    if (e.clientY < r.top + r.height / 2) { move(cur, -1); return }
  }
  if (cur < config.modules.length - 1 && rows[cur + 1]) {
    const r = rows[cur + 1].getBoundingClientRect()
    if (e.clientY > r.top + r.height / 2) { move(cur, 1); return }
  }
}
function onModDragUp(e) {
  if (!modDrag) return
  modDrag = null
  e.stopPropagation()
}

// ---------- 坐标换算：一律存百分比 ----------
function toPct(e, el) {
  const r = el.getBoundingClientRect()
  return {
    x: ((e.clientX - r.left) / r.width) * 100,
    y: ((e.clientY - r.top) / r.height) * 100
  }
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }

function hotStyle(h) {
  return { left: h.x + '%', top: h.y + '%', width: h.w + '%', height: h.h + '%' }
}
const draftStyle = computed(() => draft.value ? hotStyle(draft.value) : {})

// ---------- 图上拖拽：画新框 / 移动热区 / 缩放热区 ----------
function onCanvasDown(e, mi) {
  if (!editing.value || !drawMode.value) return  // 只有「添加热区」选中时才画框，否则页面自由滑动
  if (config.modules[mi].type === 'text') return  // 文字模块热区固定为整个模块，不允许画新框
  if (e.target.closest && e.target.closest('.hp-hot')) return  // 点在热区上交给热区自己处理
  const el = e.currentTarget
  const p = toPct(e, el)
  drag = { kind: 'draw', mi, sx: p.x, sy: p.y, el }
  draft.value = { mi, x: p.x, y: p.y, w: 0, h: 0 }
  if (el.setPointerCapture) el.setPointerCapture(e.pointerId)
}

// 点在已有热区上：判断是移动还是拖右下角缩放
function onHotDown(e, mi, hi) {
  if (!editing.value || config.modules[mi].type === 'text') return  // 文字模块热区固定，不可移动/缩放
  e.stopPropagation()
  const isResize = !!(e.target.closest && e.target.closest('.hp-hot-resize'))
  const h = config.modules[mi].hotspots[hi]
  const el = e.currentTarget.closest('.hp-canvas')
  const p = toPct(e, el)
  drag = {
    kind: isResize ? 'resize' : 'move',
    mi, hi, sx: p.x, sy: p.y, el,
    orig: { x: h.x, y: h.y, w: h.w, h: h.h }
  }
  activeModule.value = mi
  activeHot.value = hi
  if (el.setPointerCapture) el.setPointerCapture(e.pointerId)
}

function onCanvasMove(e) {
  if (!drag) return
  const p = toPct(e, drag.el)
  if (drag.kind === 'draw') {
    draft.value = {
      mi: drag.mi,
      x: Math.min(drag.sx, p.x),
      y: Math.min(drag.sy, p.y),
      w: Math.abs(p.x - drag.sx),
      h: Math.abs(p.y - drag.sy)
    }
  } else {
    const h = config.modules[drag.mi].hotspots[drag.hi]
    const dx = p.x - drag.sx
    const dy = p.y - drag.sy
    if (drag.kind === 'move') {
      h.x = clamp(drag.orig.x + dx, 0, 100 - h.w)
      h.y = clamp(drag.orig.y + dy, 0, 100 - h.h)
    } else if (drag.kind === 'resize') {
      h.w = clamp(drag.orig.w + dx, 3, 100 - h.x)
      h.h = clamp(drag.orig.h + dy, 3, 100 - h.y)
    }
  }
}

function onCanvasUp() {
  if (!drag) return
  const d = drag
  drag = null
  if (d.kind === 'draw') {
    const r = draft.value
    draft.value = null
    if (!r || r.w < 2 || r.h < 2) return
    config.modules[d.mi].hotspots.push({
      id: 'h_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      x: r.x, y: r.y, w: r.w, h: r.h, label: '', url: ''
    })
    activeModule.value = d.mi
    activeHot.value = config.modules[d.mi].hotspots.length - 1
    saveLocal()
    scrollPanelHotIntoView(activeHot.value)   // 面板滚到新建的热区行
    showTip('热区已添加，在右侧填链接')
  } else {
    saveLocal()
  }
}

function onHotClick(mi, hi) {
  if (editing.value) {
    activeModule.value = mi
    activeHot.value = hi
    scrollPanelHotIntoView(hi)   // 面板滚动到对应热区行，保持视线同步
    return
  }
  const h = config.modules[mi].hotspots[hi]
  if (!h.url) { showTip('这个热区还没有设置链接'); return }
  if (/^javascript:/i.test(h.url.trim())) { showTip('出于安全考虑，不允许 javascript: 链接'); return }
  openExternal(h.url)
}

// iOS（含微信内置浏览器）对 window.open 拦截严格：自定义 scheme 一律走导航，http(s) 在 iOS 上改用 location.href
function openExternal(url) {
  const u = String(url || '').trim()
  if (!u) return
  // 自定义 scheme（taobao:// 等唤起 App）：window.open 在 iOS 会被静默拦截，必须用导航
  if (!/^https?:\/\//i.test(u)) {
    window.location.href = u
    return
  }
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (isIOS) window.location.href = u
  else window.open(u, '_blank', 'noopener')
}

// ---------- 右侧面板操作 ----------
// 点面板模块：选中并把图上对应模块滚到视线；点图上模块：把面板对应行滚到视线
function selectModule(mi) {
  activeModule.value = mi
  activeHot.value = -1
  scrollCanvasModuleIntoView(mi)
}
function onCanvasModuleClick(mi) {
  if (!editing.value || (drawMode.value && config.modules[mi].type !== 'text')) return  // 画热区模式下不抢，避免清掉新建热区的选中
  activeModule.value = mi
  activeHot.value = config.modules[mi].type === 'text' ? 0 : -1  // 文字模块直接展开其固定热区的链接
  scrollPanelModuleIntoView(mi)
}
function onTextFocus(mi) {
  activeModule.value = mi
  activeHot.value = 0
  scrollPanelHotIntoView(0)
}
function scrollCanvasModuleIntoView(mi) {
  nextTick(() => {
    const el = document.querySelector('.hp-module[data-mi="' + mi + '"]')
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}
function scrollPanelModuleIntoView(mi) {
  nextTick(() => {
    const body = panelBodyRef.value
    if (!body) return
    const row = body.querySelector('.hp-prow[data-mi="' + mi + '"]')
    if (!row) return
    const r = row.getBoundingClientRect()
    const b = body.getBoundingClientRect()
    if (r.top < b.top || r.bottom > b.bottom) {
      body.scrollTo({ top: body.scrollTop + (r.top - b.top) - (b.height - r.height) / 2, behavior: 'smooth' })
    }
  })
}

// 点面板热区：选中并把图上对应热区滚动到视线内（双向联动）
function selectHot(hi) {
  activeHot.value = hi
  scrollCanvasHotIntoView(activeModule.value, hi)
}
// 点热区序号：再次点同一个则收起，实现就地展开/收起链接输入
function toggleHotExpand(hi) {
  activeHot.value = activeHot.value === hi ? -1 : hi
  if (activeHot.value === hi) scrollCanvasHotIntoView(activeModule.value, hi)
}

// 把图上某个热区滚动到页面视线中央（点面板热区时调用）
function scrollCanvasHotIntoView(mi, hi) {
  nextTick(() => {
    const el = document.querySelector('.hp-hot[data-mi="' + mi + '"][data-hi="' + hi + '"]')
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}
// 把面板里某个热区行滚动到面板可视区（点图上热区时调用）
function scrollPanelHotIntoView(hi) {
  nextTick(() => {
    const body = panelBodyRef.value
    if (!body) return
    const row = body.querySelector('.hp-hotrow[data-hi="' + hi + '"]')
    if (!row) return
    const r = row.getBoundingClientRect()
    const b = body.getBoundingClientRect()
    if (r.top < b.top || r.bottom > b.bottom) {
      body.scrollTo({ top: body.scrollTop + (r.top - b.top) - (b.height - r.height) / 2, behavior: 'smooth' })
    }
  })
}
// 图上/面板通用的按模块删除热区
function deleteHotAtModule(mi, hi) {
  const mod = config.modules[mi]
  if (!mod || !mod.hotspots[hi]) return
  if (!confirm('确定删除这个热区？')) return
  mod.hotspots.splice(hi, 1)
  // 同步右侧面板选中状态，避免越界
  if (activeModule.value === mi) {
    if (activeHot.value === hi) activeHot.value = -1
    else if (activeHot.value > hi) activeHot.value -= 1
  }
  saveLocal()
  showTip('热区已删除')
}
function deleteHotAt(hi) { deleteHotAtModule(activeModule.value, hi) }

// 简单自定义热区名称
function renameHot(mi, hi) {
  const h = config.modules[mi]?.hotspots[hi]
  if (!h) return
  const name = window.prompt('给这个热区起个名字（可留空）：', h.label || '')
  if (name === null) return  // 取消
  h.label = name.trim().slice(0, 20)
  activeModule.value = mi
  activeHot.value = hi
  saveLocal()
  showTip(h.label ? '名称已更新' : '名称已清空')
}

function onPanelDown(e) {
  if (e.target.closest && e.target.closest('button, input')) return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  panelDrag = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top }
  if (el.setPointerCapture) el.setPointerCapture(e.pointerId)
}
function onPanelMove(e) {
  if (!panelDrag) return
  const w = e.currentTarget.offsetWidth
  panelX.value = clamp(panelDrag.ox + e.clientX - panelDrag.sx, 4, window.innerWidth - w - 4)
  panelY.value = clamp(panelDrag.oy + e.clientY - panelDrag.sy, 4, window.innerHeight - 60)
}
function onPanelUp() { panelDrag = null }
</script>

<style scoped>
.hp {
  --hp-bg: #f5f5f5;
  --hp-ink: #1f2937;
  --hp-sub: #8a8f99;
  --hp-orange: #ff5000;
  --hp-line: #ececf0;
  background: var(--hp-bg);
  min-height: 70vh;
  margin: -32px -20px;
  padding: 12px 12px 40px;
  border-radius: 0;
}
.hp-inner {
  max-width: 520px;
  margin: 0 auto;
}

/* 顶部资料栏 */
.hp-profile {
  display: flex;
  align-items: center;
  gap: 12px;
  background: #fff;
  border-radius: 14px;
  padding: 14px 16px;
  margin-bottom: 12px;
}
.hp-avatar {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: linear-gradient(135deg, #ffe9a8, #ffb648);
  overflow: hidden;
  flex-shrink: 0;
}
.hp-avatar img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.hp-name {
  font-size: 17px;
  font-weight: 700;
  color: var(--hp-ink);
  line-height: 1.3;
}
.hp-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.hp-express {
  background: linear-gradient(135deg, #ff7a1a, var(--hp-orange));
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  padding: 9px 16px;
  border-radius: 999px;
  box-shadow: 0 3px 10px -3px rgba(255, 80, 0, .5);
}
.hp-gear {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: #f2f3f5;
  color: #6b7280;
  font-size: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.hp-gear.on {
  background: color-mix(in srgb, var(--primary) 12%, #fff);
  color: var(--primary);
}

/* 编辑工具条 */
.hp-editbar {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  color: #9a3412;
  border-radius: 10px;
  padding: 9px 14px;
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}
.hp-editbar-btns {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.hp-editbar button {
  background: var(--hp-orange);
  color: #fff;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 13px;
  white-space: nowrap;
}
.hp-editbar button.hp-addmod-btn {
  background: #fff;
  color: var(--hp-orange);
  border: 1px solid var(--hp-orange);
}
.hp-editbar button.hp-draw-btn {
  background: #fff;
  color: var(--hp-orange);
  border: 1px solid var(--hp-orange);
}
.hp-editbar button.hp-draw-btn.on {
  background: var(--hp-orange);
  color: #fff;
}
.hp-editbar button.hp-cancel-btn {
  background: #fff;
  color: #6b7280;
  border: 1px solid #d1d5db;
}
.hp-editbar button.hp-export-btn {
  background: #2563eb;
  color: #fff;
}
/* 协议切换按钮 + 小菜单 */
.hp-proto-wrap { position: relative; }
.hp-editbar button.hp-proto-btn {
  background: #7c3aed;
  color: #fff;
}
.hp-proto-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, .12);
}
.hp-editbar .hp-proto-menu button {
  background: #f5f3ff;
  color: #5b21b6;
  border: 1px solid #ede9fe;
  padding: 7px 16px;
  border-radius: 8px;
  text-align: left;
}
.hp-editbar .hp-proto-menu button:hover { background: #ede9fe; }

/* 模块外左侧工具列（仅编辑模式） */
.hp-modrow {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.hp-modtools {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 30px;
  flex-shrink: 0;
  padding-top: 8px;
}
.hp-modtool {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid var(--hp-line);
  color: #4b5563;
  font-size: 14px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .06);
}
.hp-modtool:disabled {
  opacity: .35;
  cursor: not-allowed;
}
.hp-modtool-drag {
  cursor: grab;
  touch-action: none;
  color: var(--hp-orange);
  border-color: #fed7aa;
}
.hp-modtool-drag:active {
  cursor: grabbing;
  background: #fff7ed;
}
.hp-modtool-del {
  color: #dc2626;
  border-color: #fecaca;
}

/* 图片模块 */
.hp-module {
  flex: 1;
  min-width: 0;
  background: #fff;
  border-radius: 14px;
  overflow: hidden;
  margin-bottom: 12px;
  transition: box-shadow .18s ease;
}
/* 模块聚焦：淡蓝描边，刻意弱化，避免和热区的橙色高亮混淆 */
.hp-module.mod-active {
  box-shadow: 0 0 0 2px #93c5fd, 0 1px 8px rgba(59, 130, 246, .12);
}
.hp-modbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: #fafafa;
  border-bottom: 1px solid var(--hp-line);
  flex-wrap: wrap;
}
.hp-modbar-title {
  font-size: 13px;
  color: var(--hp-sub);
  font-weight: 600;
}
.hp-modbar-btns {
  display: flex;
  gap: 6px;
}
.hp-modbar-btns button {
  background: #fff;
  border: 1px solid var(--hp-line);
  color: #4b5563;
  font-size: 12px;
  padding: 5px 10px;
  border-radius: 6px;
}
.hp-modbar-btns button:disabled {
  opacity: .4;
  cursor: not-allowed;
}
.hp-modbar-btns button.danger {
  color: #dc2626;
  border-color: #fecaca;
}

.hp-canvas {
  position: relative;
  line-height: 0;
}
/* 仅「添加热区」选中时锁住滚动；未选中时页面可自由上下滑动 */
.hp-canvas.draw-mode {
  touch-action: none;
  outline: 2px dashed var(--hp-orange);
  outline-offset: -2px;
}
.hp-img {
  display: block;
  width: 100%;
  height: auto;
  user-select: none;
  -webkit-user-drag: none;
}
/* 文字模块：80% 黑 = rgb(51,51,51) = #333，字号加大两档、加粗、水平垂直居中 */
.hp-textbox {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  padding: 18px 16px;
  line-height: 1.6;
}
.hp-textcontent {
  width: 100%;
  font-size: 20px;
  font-weight: 700;
  color: #333;
  text-align: center;
  white-space: pre-wrap;
  word-break: break-word;
}
.hp-textarea {
  display: block;
  width: 100%;
  box-sizing: border-box;
  min-height: 84px;
  padding: 8px 10px;
  border: 1px dashed var(--hp-line, #e5e7eb);
  border-radius: 8px;
  background: #fffdf9;
  color: #333;
  font: inherit;
  font-size: 20px;
  font-weight: 700;
  text-align: center;
  line-height: 1.6;
  resize: vertical;
  touch-action: auto;
}
/* 编辑态下固定热区只作视觉提示，不吃指针，保证文字可输入 */
.hp-hot.hp-hot-fixed.editing {
  pointer-events: none;
  cursor: default;
}
.hp-hot {
  position: absolute;
  box-sizing: border-box;
  cursor: pointer;
}
.hp-hot.editing {
  background: color-mix(in srgb, var(--primary) 16%, transparent);
  border: 2px solid var(--primary);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, .7) inset;
  cursor: move;
}
.hp-hot.editing.active {
  background: color-mix(in srgb, var(--hp-orange) 20%, transparent);
  border-color: var(--hp-orange);
}
.hp-hot-no {
  position: absolute;
  top: -2px;
  left: -2px;
  max-width: calc(100% - 44px);   /* 给右上角两个按钮留位置 */
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 0 0 8px 0;
  background: var(--primary);
  color: #fff;
  font-size: 12px;
  line-height: 20px;
  text-align: center;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: auto;   /* 名字标签作为拖拽手柄，需要接收 pointer 事件 */
  cursor: move;
  touch-action: none;     /* 拖动时不被浏览器当作页面滚动 */
  user-select: none;
}
/* 热区右上角：改名 / 删除 小按钮 */
.hp-hot-tool {
  position: absolute;
  top: -2px;
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 6px 0 0 0;
  color: #fff;
  font-size: 12px;
  line-height: 20px;
  text-align: center;
  font-weight: 700;
  box-shadow: 0 1px 3px rgba(0,0,0,.25);
}
.hp-hot-rename {
  right: 18px;
  background: #2563eb;
}
.hp-hot-del {
  right: -2px;
  background: #dc2626;
}
.hp-hot-resize {
  position: absolute;
  right: -6px;
  bottom: -6px;
  width: 14px;
  height: 14px;
  background: var(--hp-orange);
  border: 2px solid #fff;
  border-radius: 3px;
  cursor: nwse-resize;
  touch-action: none;
  z-index: 2;
}
.hp-draft {
  background: color-mix(in srgb, var(--hp-orange) 20%, transparent);
  border: 2px dashed var(--hp-orange);
  pointer-events: none;
}

.hp-add {
  display: block;
  width: 100%;
  background: #fff;
  border: 1.5px dashed #d1d5db;
  color: var(--primary);
  font-size: 15px;
  font-weight: 600;
  padding: 16px;
  border-radius: 14px;
}
.hp-empty {
  text-align: center;
  color: var(--hp-sub);
  background: #fff;
  border-radius: 14px;
  padding: 40px 16px;
  font-size: 13px;
  line-height: 1.8;
}

/* 弹窗 */
.hp-mask {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, .55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9998;
  padding: 20px;
}
.hp-dialog {
  background: #fff;
  border-radius: 14px;
  width: 100%;
  max-width: 380px;
  padding: 22px;
  color: var(--hp-ink);
}
.hp-dialog h3 {
  margin: 0 0 16px;
  font-size: 17px;
}
.hp-dialog label {
  display: block;
  font-size: 12px;
  color: var(--hp-sub);
  margin: 12px 0 6px;
}
.hp-dialog input {
  width: 100%;
  box-sizing: border-box;
}
.hp-dialog-btns {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
  flex-wrap: wrap;
}
.hp-dialog-btns button {
  background: #f3f4f6;
  color: #374151;
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 14px;
}
.hp-dialog-btns button.primary {
  background: var(--hp-orange);
  color: #fff;
}
.hp-dialog-btns button.danger {
  background: #fef2f2;
  color: #dc2626;
  margin-right: auto;
}
.hp-err {
  color: #dc2626;
  font-size: 12px;
  margin: 8px 0 0;
}

/* ===== 右侧可拖动编辑面板 ===== */
.hp-panel {
  position: fixed;
  z-index: 9000;
  width: 300px;
  max-height: calc(100vh - 100px);
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid var(--hp-line);
  border-radius: 14px;
  box-shadow: 0 12px 40px rgba(15, 23, 42, .25);
  color: var(--hp-ink);
  overflow: hidden;
}
.hp-panel-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: linear-gradient(135deg, #ff7a1a, var(--hp-orange));
  color: #fff;
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.hp-panel-bar:active { cursor: grabbing; }
.hp-grip {
  font-size: 13px;
  letter-spacing: -3px;
  opacity: .85;
}
.hp-panel-title {
  font-size: 14px;
  font-weight: 600;
  flex: 1;
}
.hp-panel-save {
  background: #fff;
  color: var(--hp-orange);
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 6px;
  white-space: nowrap;
}
.hp-panel-close {
  background: rgba(255, 255, 255, .2);
  color: #fff;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.hp-panel-body {
  padding: 10px 12px 14px;
  overflow-y: auto;
}
.hp-sec-label {
  margin: 6px 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--hp-sub);
}
.hp-prow {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border: 1px solid var(--hp-line);
  border-radius: 8px;
  margin-bottom: 6px;
  cursor: pointer;
}
.hp-prow.sel {
  border-color: #93c5fd;
  background: #f5f9ff;
}
.hp-pidx {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: #f3f4f6;
  color: #6b7280;
  font-size: 11px;
  line-height: 20px;
  text-align: center;
  font-weight: 600;
}
.hp-pname {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  color: var(--hp-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hp-pbtns {
  display: flex;
  gap: 3px;
  flex-shrink: 0;
}
.hp-pbtns button,
.hp-pdel {
  background: #f3f4f6;
  color: #4b5563;
  font-size: 11px;
  padding: 3px 6px;
  border-radius: 5px;
}
.hp-pbtns button:disabled { opacity: .35; cursor: not-allowed; }
.hp-pbtns button.danger,
.hp-pdel { color: #dc2626; background: #fef2f2; }
.hp-pdel { padding: 3px 8px; }

/* 热区行：名称直接改 + 点序号就地展开链接 */
.hp-hotrow {
  border: 1px solid var(--hp-line);
  border-radius: 8px;
  margin-bottom: 6px;
  overflow: hidden;
}
.hp-hotrow.sel {
  border-color: var(--hp-orange);
  background: #fff7ed;
}
.hp-hotline {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
}
.hp-pidx-btn {
  border: none;
  cursor: pointer;
}
.hp-pidx-btn:hover { background: var(--hp-orange); color: #fff; }
.hp-hotname {
  flex: 1;
  min-width: 0;
  border: 1px solid transparent;
  background: transparent;
  font-size: 12.5px;
  color: var(--hp-ink);
  padding: 4px 6px;
  border-radius: 5px;
}
.hp-hotname:hover { border-color: var(--hp-line); background: #fff; }
.hp-hotname:focus { border-color: var(--hp-orange); background: #fff; outline: none; }
.hp-hotname::placeholder { color: #9ca3af; }
.hp-hotexpand {
  padding: 2px 10px 10px 34px;
}
.hp-hotexpand label {
  display: block;
  font-size: 11px;
  color: var(--hp-sub);
  margin-bottom: 4px;
}
.hp-hotexpand input {
  width: 100%;
  box-sizing: border-box;
  font-size: 12.5px;
  padding: 7px 9px;
}
.hp-padd {
  width: 100%;
  background: #fff7ed;
  border: 1px dashed #fdba74;
  color: var(--hp-orange);
  font-size: 13px;
  font-weight: 600;
  padding: 9px;
  border-radius: 8px;
  margin-top: 2px;
}
.hp-pempty {
  font-size: 12px;
  color: var(--hp-sub);
  text-align: center;
  padding: 10px 0;
}
.hp-hedit {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--hp-line);
}
.hp-hedit label {
  display: block;
  font-size: 12px;
  color: var(--hp-sub);
  margin: 8px 0 4px;
}
.hp-hedit input {
  width: 100%;
  box-sizing: border-box;
  font-size: 13px;
  padding: 8px 10px;
}
.hp-hint {
  font-size: 11px;
  color: var(--hp-sub);
  line-height: 1.5;
  margin: 8px 0 0;
}

.hp-tip {
  position: fixed;
  left: 50%;
  bottom: 32px;
  transform: translateX(-50%);
  background: rgba(17, 24, 39, .92);
  color: #fff;
  padding: 10px 18px;
  border-radius: 999px;
  font-size: 13px;
  z-index: 9999;
  white-space: nowrap;
}
.hp-fade-enter-active, .hp-fade-leave-active { transition: opacity .2s; }
.hp-fade-enter-from, .hp-fade-leave-to { opacity: 0; }

@media (max-width: 859px) {
  .hp { margin: -24px -14px; padding: 10px 10px 30px; }
}
@media (max-width: 479px) {
  .hp { margin: -18px -12px; padding: 10px 8px 26px; }
}
@media (max-width: 390px) {
  .hp { margin: -14px -10px; padding: 8px 6px 24px; }
  .hp-name { font-size: 15px; }
  .hp-express { padding: 8px 12px; font-size: 13px; }
}
</style>
