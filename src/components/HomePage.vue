<template>
  <div class="hp">
    <div class="hp-inner">
      <!-- 顶部资料栏（对应截图顶部：去掉粉丝数与关注按钮） -->
      <div class="hp-profile">
        <div class="hp-avatar">😺</div>
        <div class="hp-name">{{ config.title }}</div>
        <div class="hp-actions">
          <button class="hp-express" @click="$emit('go-tools')">📦 快递</button>
          <button class="hp-gear" :class="{ on: editing }" title="设置" @click="onGearClick">⚙️</button>
        </div>
      </div>

      <!-- 编辑模式工具条 -->
      <div v-if="editing" class="hp-editbar">
        <span>🛠 编辑模式</span>
        <button @click="finishEdit">✓ 完成</button>
      </div>

      <!-- 图片模块列表 -->
      <div v-for="(mod, mi) in config.modules" :key="mod.id" class="hp-module">
        <div v-if="editing" class="hp-modbar">
          <span class="hp-modbar-title">模块 {{ mi + 1 }} · {{ mod.hotspots.length }} 个热区</span>
          <div class="hp-modbar-btns">
            <button :disabled="mi === 0" title="上移" @click="move(mi, -1)">↑</button>
            <button :disabled="mi === config.modules.length - 1" title="下移" @click="move(mi, 1)">↓</button>
            <button @click="replaceImage(mi)">换图</button>
            <button class="danger" @click="removeModule(mi)">删除</button>
          </div>
        </div>

        <div
          class="hp-canvas"
          :class="{ editing }"
          @pointerdown="onDown($event, mi)"
          @pointermove="onMove"
          @pointerup="onUp"
          @pointercancel="onUp"
        >
          <img :src="mod.image" class="hp-img" draggable="false" alt="" />
          <div
            v-for="(h, hi) in mod.hotspots"
            :key="h.id"
            class="hp-hot"
            :class="{ editing }"
            :style="hotStyle(h)"
            @click.stop="onHotClick(mi, hi)"
          >
            <span v-if="editing" class="hp-hot-no">{{ hi + 1 }}</span>
          </div>
          <div v-if="draft && draft.mi === mi" class="hp-hot hp-draft" :style="draftStyle"></div>
        </div>
      </div>

      <!-- 新增模块 / 空状态 -->
      <button v-if="editing" class="hp-add" @click="pickModuleImage()">＋ 添加图片模块</button>
      <div v-if="!config.modules.length" class="hp-empty">
        还没有图片模块。<br />点右上角 ⚙️ 输入密码进入编辑模式即可添加。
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

    <!-- 热区编辑弹窗（新增 / 修改 / 删除） -->
    <div v-if="hotEditor" class="hp-mask" @click.self="closeHotEditor">
      <div class="hp-dialog">
        <h3>{{ hotEditor.isNew ? '新增热区' : '编辑热区' }}</h3>
        <label>名称（可选）</label>
        <input v-model="hotEditor.label" placeholder="如：领红包" />
        <label>跳转链接</label>
        <input v-model="hotEditor.url" placeholder="https://... 或 taobao://..." />
        <div class="hp-dialog-btns">
          <button v-if="!hotEditor.isNew" class="danger" @click="deleteHot">删除热区</button>
          <button @click="closeHotEditor">取消</button>
          <button class="primary" @click="saveHot">保存</button>
        </div>
      </div>
    </div>

    <transition name="hp-fade">
      <div v-if="tip" class="hp-tip">{{ tip }}</div>
    </transition>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'

// ===== 在这里修改进入编辑模式的密码 =====
const ADMIN_PASSWORD = 'Szz999110'
const STORE_KEY = 'home-hotspots-v1'

const config = reactive({ title: '薯仔仔', modules: [] })
const editing = ref(false)
const pwdVisible = ref(false)
const pwdInput = ref('')
const pwdErr = ref(false)
const draft = ref(null)
const hotEditor = ref(null)
const tip = ref('')
let drag = null
let tipTimer = null

function showTip(msg) {
  tip.value = msg
  clearTimeout(tipTimer)
  tipTimer = setTimeout(() => { tip.value = '' }, 2200)
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(config))
  } catch (e) {
    showTip('保存失败：本地空间不足，请减少图片或换更小的图')
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return
    const data = JSON.parse(raw)
    if (data && Array.isArray(data.modules)) {
      config.modules = data.modules
      if (data.title) config.title = data.title
    }
  } catch (e) {
    console.warn('主页配置读取失败', e)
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
function submitPwd() {
  if (pwdInput.value === ADMIN_PASSWORD) {
    editing.value = true
    pwdVisible.value = false
    showTip('已进入编辑模式')
  } else {
    pwdErr.value = true
  }
}
function finishEdit() {
  editing.value = false
  draft.value = null
  save()
  showTip('已保存并退出编辑模式')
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
        mod.hotspots = []
        showTip('图片已替换，原热区已清空')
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
      save()
    } catch (e) {
      showTip('图片读取失败，请换一张试试')
    }
  }
  input.click()
}
function replaceImage(mi) { pickModuleImage(mi) }

function removeModule(mi) {
  if (!confirm('确定删除这个模块及其所有热区？')) return
  config.modules.splice(mi, 1)
  save()
}
function move(mi, dir) {
  const j = mi + dir
  if (j < 0 || j >= config.modules.length) return
  const arr = config.modules
  const tmp = arr[mi]
  arr[mi] = arr[j]
  arr[j] = tmp
  save()
}

// ---------- 热区绘制：坐标一律存百分比 ----------
function toPct(e, el) {
  const r = el.getBoundingClientRect()
  return {
    x: ((e.clientX - r.left) / r.width) * 100,
    y: ((e.clientY - r.top) / r.height) * 100
  }
}
function onDown(e, mi) {
  if (!editing.value) return
  if (e.target.closest && e.target.closest('.hp-hot')) return
  const el = e.currentTarget
  const p = toPct(e, el)
  drag = { mi, sx: p.x, sy: p.y, el }
  draft.value = { mi, x: p.x, y: p.y, w: 0, h: 0 }
  if (el.setPointerCapture) el.setPointerCapture(e.pointerId)
}
function onMove(e) {
  if (!drag || !draft.value) return
  const p = toPct(e, drag.el)
  draft.value = {
    mi: drag.mi,
    x: Math.min(drag.sx, p.x),
    y: Math.min(drag.sy, p.y),
    w: Math.abs(p.x - drag.sx),
    h: Math.abs(p.y - drag.sy)
  }
}
function onUp() {
  if (!drag || !draft.value) return
  const d = draft.value
  drag = null
  draft.value = null
  if (d.w < 2 || d.h < 2) return
  openEditor(d.mi, -1, d)
}

function hotStyle(h) {
  return { left: h.x + '%', top: h.y + '%', width: h.w + '%', height: h.h + '%' }
}
const draftStyle = computed(() => draft.value ? hotStyle(draft.value) : {})

function onHotClick(mi, hi) {
  const h = config.modules[mi].hotspots[hi]
  if (!editing.value) {
    if (!h.url) { showTip('这个热区还没有设置链接'); return }
    if (/^javascript:/i.test(h.url.trim())) { showTip('出于安全考虑，不允许 javascript: 链接'); return }
    window.open(h.url, '_blank', 'noopener')
    return
  }
  openEditor(mi, hi, null)
}
function openEditor(mi, hi, rect) {
  const h = hi >= 0 ? config.modules[mi].hotspots[hi] : null
  hotEditor.value = {
    mi, hi,
    isNew: hi < 0,
    rect: h ? null : rect,
    label: h ? h.label : '',
    url: h ? h.url : ''
  }
}
function closeHotEditor() { hotEditor.value = null }

function saveHot() {
  const ed = hotEditor.value
  if (!ed) return
  const url = ed.url.trim()
  if (!url) { showTip('请填写跳转链接'); return }
  if (/^javascript:/i.test(url)) { showTip('不允许 javascript: 链接'); return }
  const mod = config.modules[ed.mi]
  if (ed.isNew) {
    mod.hotspots.push({
      id: 'h_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      x: ed.rect.x, y: ed.rect.y, w: ed.rect.w, h: ed.rect.h,
      label: ed.label.trim(), url
    })
    showTip('热区已添加')
  } else {
    const h = mod.hotspots[ed.hi]
    h.label = ed.label.trim()
    h.url = url
    showTip('热区已更新')
  }
  save()
  hotEditor.value = null
}
function deleteHot() {
  const ed = hotEditor.value
  if (!ed || ed.isNew) return
  if (!confirm('确定删除这个热区？')) return
  config.modules[ed.mi].hotspots.splice(ed.hi, 1)
  save()
  hotEditor.value = null
  showTip('热区已删除')
}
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
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  flex-shrink: 0;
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
  align-items: center;
  justify-content: space-between;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  color: #9a3412;
  border-radius: 10px;
  padding: 9px 14px;
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}
.hp-editbar button {
  background: var(--hp-orange);
  color: #fff;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 13px;
}

/* 图片模块 */
.hp-module {
  background: #fff;
  border-radius: 14px;
  overflow: hidden;
  margin-bottom: 12px;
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
.hp-canvas.editing {
  touch-action: none;
}
.hp-img {
  display: block;
  width: 100%;
  height: auto;
  user-select: none;
  -webkit-user-drag: none;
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
}
.hp-hot-no {
  position: absolute;
  top: -2px;
  left: -2px;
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
