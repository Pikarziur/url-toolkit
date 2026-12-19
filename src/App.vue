<template>
  <div>
    <!-- ===== 首页：淘宝风格多图多热区 ===== -->
    <HomePage v-if="page === 'home'" @go-tools="page = 'tools'" />

    <!-- ===== 附页：原快递工具 ===== -->
    <template v-else>
    <button class="back-home" @click="page = 'home'">← 返回首页</button>

    <div class="header">
      <h1>📦 快递回收工具</h1>
      <p>查禁拍 · 虚拟地址 · 一键操作</p>
    </div>

    <!-- ===== 顶部 Tab 切换栏（强化视觉效果） ===== -->
    <div class="tab-bar" role="tablist">
      <button
        class="tab-btn"
        :class="{ active: currentTab === 'ban' }"
        role="tab"
        :aria-selected="currentTab === 'ban'"
        @click="currentTab = 'ban'"
      >
        <span class="tab-icon">🛑</span>
        <span class="tab-text">查禁拍</span>
      </button>
      <button
        class="tab-btn"
        :class="{ active: currentTab === 'addr' }"
        role="tab"
        :aria-selected="currentTab === 'addr'"
        @click="currentTab = 'addr'"
      >
        <span class="tab-icon">📍</span>
        <span class="tab-text">虚拟址</span>
      </button>
    </div>

    <!-- ===== Tab 2: 查禁拍 ===== -->
    <div v-show="currentTab === 'ban'">
      <section class="card ban-card">
        <!-- 标题 + 总数 -->
        <div class="ban-header">
          <h2 class="card-title ban-title">
            <span class="icon">🔍</span> 查询禁拍店铺
            <template v-if="!banLoading && !banLoadError">
              <span class="ban-total-inline">（共 <strong class="ban-total">{{ banTotalLoaded }}</strong> 条 · 更新于 <strong class="ban-update-date">{{ BAN_DATA_UPDATED }}</strong>）</span>
            </template>
          </h2>
        </div>

        <!-- 数据源细分 / 加载提示（固定高度，防止刷新时面板跳动） -->
        <div class="ban-sub-row">
          <p v-if="!banLoadError" class="ban-src-breakdown">
            <template v-if="banLoading">⏳ 正在加载自定义禁拍库…</template>
            <template v-else>anheng：{{ banSrcStats.anheng }} · error：{{ banSrcStats.error }} · long：{{ banSrcStats.long }} · 自定义：{{ banSrcStats.custom }}</template>
          </p>
          <div v-else class="ban-src-breakdown ban-load-error-inline">
            <span>❌ 数据加载失败：{{ banLoadError }}</span>
            <button class="btn-ghost" @click="loadBanData">🔄 重试</button>
          </div>
        </div>

        <!-- 搜索输入 -->
        <div class="ban-search">
          <input
            v-model="banKeyword"
            type="text"
            placeholder="输入店铺名称…"
            spellcheck="false"
            class="ban-search-input"
          />
          <button
            v-if="banKeyword"
            class="btn-ghost ban-clear-btn"
            title="清空输入"
            @click="banKeyword = ''"
          >✕ 清空</button>
        </div>

        <!-- 操作按钮行（搜索框下面） -->
        <div class="ban-actions">
          <button class="btn-primary ban-custom-btn" @click="banDialogVisible = true">
            ➕ 自定义
          </button>
          <button
            class="btn-ghost ban-manage-btn"
            :class="{ active: banManageMode }"
            @click="toggleBanManage"
          >
            🛠 管理{{ banManageMode ? '中' : '' }}（{{ customList.length }}）
          </button>
          <button class="btn-ghost ban-refresh" title="刷新数据" @click="loadBanData">
            🔄 刷新
          </button>
        </div>

        <!-- 管理模式：自定义列表 -->
        <div v-if="banManageMode" class="ban-manage-panel">
          <div v-if="customList.length === 0" class="ban-manage-empty muted">
            还没有自定义禁拍条目，点「➕ 自定义」开始
          </div>
          <div v-else>
            <!-- 全选栏 -->
            <div class="ban-manage-bar">
              <div class="ban-manage-left">
                <button class="ban-toggle-all" @click="toggleBanSelectAll">
                  {{ banSelectAll ? '取消全选' : '全选' }}
                </button>
                <button class="ban-toggle-all" @click="invertBanSelect">反选</button>
                <span class="ban-selected-info muted" v-if="banSelectedCount > 0">已选 {{ banSelectedCount }} / {{ customList.length }}</span>
              </div>
              <button
                class="btn-danger ban-batch-del"
                :disabled="banSelectedCount === 0 || banDeleting"
                @click="batchDeleteCustom"
              >
                {{ banDeleting ? '删除中…' : `🗑 删除选中 (${banSelectedCount})` }}
              </button>
            </div>
            <!-- 自定义条目列表 -->
            <ul class="ban-manage-list">
              <li v-for="(item, idx) in customList" :key="idx" class="ban-manage-item">
                <label class="ban-manage-check">
                  <input type="checkbox" :value="item" v-model="banSelected" />
                </label>
                <span class="ban-manage-text">{{ item }}</span>
              </li>
            </ul>
          </div>
        </div>

        <!-- 搜索结果状态 -->
        <div v-if="banKeyword.trim()" class="ban-result-status">
          <span class="badge" :class="{ 'badge-danger': banMatched.length > 0, 'badge-success': banMatched.length === 0 }">
            {{ banMatched.length > 0 ? `⚠️ 命中 ${banMatched.length} 条禁拍` : '✅ 未命中禁拍' }}
          </span>
          <span v-if="banMatched.length > 0" class="muted ban-search-time">
            耗时 {{ banSearchTime }}ms
          </span>
        </div>
      </section>

      <!-- 命中结果列表 -->
      <section v-if="banMatched.length > 0" class="card ban-card">
        <h2 class="card-title"><span class="icon" style="color: var(--danger);">🚨</span> 命中的禁拍条目（{{ banMatched.length }}）</h2>
        <ul class="ban-result-list">
          <li
            v-for="(item, idx) in banMatched"
            :key="idx"
            class="ban-result-item"
          >
            <span class="ban-text">{{ item.text }}</span>
            <span
              v-for="(src, sIdx) in item.sources"
              :key="sIdx"
              class="ban-src-tag"
              :data-src="src"
            >{{ banSrcLabel(src) }}</span>
            <button
              class="btn-copy ban-copy-btn"
              :class="{ copied: copied['ban_' + idx] }"
              @click="copy(item.text, 'ban_' + idx)"
            >{{ copied['ban_' + idx] ? '✓' : '📋' }}</button>
          </li>
        </ul>
      </section>

      <!-- 空状态：没输入 / 没命中 -->
      <section v-else class="card ban-card ban-empty-card">
        <div v-if="!banKeyword.trim()" class="empty-state">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          输入店铺名，实时查询是否属于禁拍
        </div>
        <div v-else class="empty-state ban-empty-ok">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>
          关键词 <strong>「{{ banKeyword.trim() }}」</strong> 在所有禁拍库中<strong>未命中</strong> ✅
        </div>
      </section>
    </div>

    <!-- ===== Tab 3: 虚拟址 ===== -->
    <div v-show="currentTab === 'addr'" class="addr-panel">
      <section class="card">
        <h2 class="card-title"><span class="icon">📍</span> 信息配置</h2>

        <div class="addr-field">
          <label class="addr-label">固定地址</label>
          <input v-model="addrForm.fixedAddress" type="text" placeholder="请输入固定地址（省市区/街道）" />
        </div>

        <div class="addr-field">
          <label class="addr-label">手机尾号</label>
          <input v-model="addrForm.tailNumber" type="text" maxlength="4" placeholder="请输入尾号（后 4 位）" />
        </div>

        <div class="addr-divider"></div>

        <p class="addr-sub-label">额外功能</p>
        <div class="addr-option-row">
          <div class="addr-radio-group" role="radiogroup">
            <button
              class="addr-radio"
              :class="{ active: addrForm.type === 'community' }"
              @click="addrForm.type = 'community'"
            >🏘 小区</button>
            <button
              class="addr-radio"
              :class="{ active: addrForm.type === 'building' }"
              @click="addrForm.type = 'building'"
            >🏢 号楼</button>
            <button
              class="addr-radio"
              :class="{ active: addrForm.type === 'shop' }"
              @click="addrForm.type = 'shop'"
            >🏪 店铺</button>
          </div>
          <label class="addr-checkbox">
            <input type="checkbox" v-model="addrForm.multiNumber" />
            <span>多号</span>
          </label>
        </div>
      </section>

      <button class="btn-primary addr-generate-btn" @click="generateRandomAddress">
        🎲 生成地址
      </button>

      <div class="addr-result-list" v-if="addrResults.length > 0">
        <section
          v-for="(info, index) in addrResults"
          :key="index"
          class="card addr-result-card"
        >
          <div class="addr-result-header">
            <span class="addr-result-index">NO.{{ index + 1 }}</span>
            <button
              class="btn-copy"
              :class="{ copied: addrCopied[index] }"
              @click="copyAddrInfo(index)"
            >
              {{ addrCopied[index] ? '✓ 已复制' : '📋 复制' }}
            </button>
          </div>
          <div class="addr-result-row">
            <span class="addr-result-prefix">姓名</span>
            <span class="addr-result-val">{{ info.name }}</span>
          </div>
          <div class="addr-result-row">
            <span class="addr-result-prefix">地址</span>
            <span class="addr-result-val">{{ info.address }}</span>
          </div>
          <div class="addr-result-row">
            <span class="addr-result-prefix">手机</span>
            <span class="addr-result-val">{{ info.phone }}</span>
          </div>
        </section>

        <button
          v-if="addrResults.length > 1"
          class="btn-primary addr-copy-all"
          :class="{ copied: addrAllCopied }"
          @click="copyAllAddrResults"
        >
          {{ addrAllCopied ? '✓ 已复制全部' : '📋 一键复制全部' }}
        </button>
      </div>
    </div>

    <!-- ===== 自定义店铺弹窗 ===== -->
    <div v-if="banDialogVisible" class="modal-overlay" @click.self="closeBanDialog">
      <div class="modal-card">
        <div class="modal-head">
          <span class="modal-title">➕ 自定义禁拍店铺</span>
          <button class="modal-close" @click="closeBanDialog">✕</button>
        </div>
        <div class="modal-body">
          <div class="modal-field">
            <label>店铺名 / 关键词</label>
            <input
              v-model="banForm.text"
              type="text"
              placeholder="输入要禁拍的店铺名或关键词"
              maxlength="200"
              spellcheck="false"
              @keyup.enter="submitBanCustom"
            />
          </div>
          <div class="modal-field">
            <label>验证密码（6 位）</label>
            <input
              v-model="banForm.password"
              type="text"
              placeholder="请输入 6 位数密码"
              @keyup.enter="submitBanCustom"
            />
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn-ghost" @click="closeBanDialog">取消</button>
          <button class="btn-primary" :disabled="banSubmitting || !banForm.text.trim() || !banForm.password.trim()" @click="submitBanCustom">
            <span v-if="banSubmitting" class="spinner"></span>
            <span v-else>确认添加</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Toast -->
    <div class="toast-stack">
      <transition-group name="list">
        <div v-for="t in toasts" :key="t.id" class="toast" :class="{ error: t.type === 'error' }">
          {{ t.msg }}
        </div>
      </transition-group>
    </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import HomePage from './components/HomePage.vue'

// ===== 页面切换：home=淘宝风格多图多热区主页；tools=原快递工具附页 =====
const page = ref('home')

// 禁拍库：本地 ban/ 目录，由 Vite 静态打包进前端，随构建发布，不依赖外部 CDN
import anhengData from '../ban/anheng.json'
import errorData  from '../ban/error.json'
import longData   from '../ban/long.json'

// ===== 查禁拍数据（本地静态库 + 自定义 KV 库） =====
// 数据更新日期由 Vite 在构建时自动注入（取 ban/*.json 最新修改时间），无需手动维护
const BAN_DATA_UPDATED = __BAN_DATA_UPDATED__

// 静态库直接从打包数据初始化——秒开、免网络、无缓存滞后
const anhengList = ref(anhengData)
const errorList  = ref(errorData)
const longList   = ref(longData)
const customList = ref([])
const banLoading = ref(false)
const banLoadError = ref('')

// 弹窗状态
const banDialogVisible = ref(false)
const banForm = reactive({ text: '', password: '' })
const banSubmitting = ref(false)

// 管理模式状态
const banManageMode = ref(false)
const banSelected = ref([])
const banDeleting = ref(false)
const banSelectAll = computed(() =>
  customList.value.length > 0 && banSelected.value.length === customList.value.length
)
const banSelectedCount = computed(() => banSelected.value.length)

function toggleBanSelectAll() {
  if (banSelectAll.value) {
    banSelected.value = []
  } else {
    banSelected.value = [...customList.value]
  }
}
function invertBanSelect() {
  const set = new Set(banSelected.value)
  banSelected.value = customList.value.filter(item => !set.has(item))
}

// 自定义库（KV）本地缓存：仅用于自定义条目的秒开，静态库随 bundle 无需缓存
const BAN_CUSTOM_CACHE_KEY = 'ban-custom-v1'

function loadCustomCache() {
  try {
    const raw = localStorage.getItem(BAN_CUSTOM_CACHE_KEY)
    if (!raw) return null
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr : null
  } catch { return null }
}

async function loadBanData() {
  // 1. 静态库（anheng/error/long）已随 bundle 加载完成，直接用
  // 2. 自定义库先读缓存 → 秒开
  const cached = loadCustomCache()
  if (cached) customList.value = cached

  // 3. 后台拉自定义库最新数据（KV）
  try {
    const resp = await fetch('/api/ban-custom')
    if (resp.ok) {
      const data = await resp.json()
      const list = Array.isArray(data.list) ? data.list : []
      customList.value = list
      try { localStorage.setItem(BAN_CUSTOM_CACHE_KEY, JSON.stringify(list)) } catch {}
    }
    banLoadError.value = ''
  } catch (e) {
    // 自定义库拉取失败不影响静态库（已展示），仅在没有缓存时提示
    if (!cached) banLoadError.value = e.message || '自定义库加载失败'
  }
}

onMounted(loadBanData)

const BAN_SOURCES = computed(() => [
  { key: 'anheng', data: anhengList.value },
  { key: 'error',  data: errorList.value },
  { key: 'long',   data: longList.value },
  { key: 'custom', data: customList.value },
])

// ---------- Tab 状态 ----------
const currentTab = ref('ban')

// ---------- 虚拟址：state ----------
const addrForm = reactive({
  fixedAddress: '',
  tailNumber: '',
  type: 'community',   // 'community' | 'building' | 'shop'
  multiNumber: false,
})
const addrResults = ref([])
const addrCopied = reactive({})
const addrAllCopied = ref(false)

// ---------- 通用：复制状态 & Toast ----------
const copied = reactive({})
const toasts = ref([])
let toastId = 0

// ---------- 查禁拍：state ----------
const banKeyword = ref('')
const banSearchTime = ref(0)

const banSrcStats = computed(() => ({
  anheng: anhengList.value.length,
  error:  errorList.value.length,
  long:   longList.value.length,
  custom: customList.value.length,
}))
const banTotalLoaded = computed(() =>
  anhengList.value.length + errorList.value.length + longList.value.length + customList.value.length
)

/**
 * 查禁拍：根据 banKeyword 在 3 个 JSON 中做模糊匹配（不区分大小写）
 * 返回 { text, sources: [anheng|error|long] } 的数组，sources 按命中库顺序
 */
const banMatched = computed(() => {
  const raw = banKeyword.value
  const kw = raw ? raw.trim().toLowerCase() : ''
  if (!kw) {
    banSearchTime.value = 0
    return []
  }
  const t0 = performance.now()
  // 用 Map 按"条目文本"聚合来源，避免同一条目在多个库命中时重复显示
  const map = new Map()
  for (const src of BAN_SOURCES.value) {
    for (const item of src.data) {
      if (!item) continue
      const s = String(item)
      if (s.toLowerCase().includes(kw)) {
        if (!map.has(s)) map.set(s, [])
        const arr = map.get(s)
        if (!arr.includes(src.key)) arr.push(src.key)
      }
    }
  }
  const out = []
  for (const [text, sources] of map) {
    out.push({ text, sources })
  }
  // 按来源数量（多的在前）+ 匹配长度（短的在前，更精准）排序
  out.sort((a, b) => {
    if (b.sources.length !== a.sources.length) return b.sources.length - a.sources.length
    return a.text.length - b.text.length
  })
  banSearchTime.value = Math.round(performance.now() - t0)
  return out
})

function banSrcLabel(key) {
  const map = { anheng: '安恒', error: '错误', long: '长库', custom: '自定义' }
  return map[key] || key
}

function closeBanDialog() {
  banDialogVisible.value = false
  banForm.text = ''
  banForm.password = ''
}

async function submitBanCustom() {
  const text = banForm.text.trim()
  const password = banForm.password.trim()
  if (!text || !password) {
    showToast('请输入店铺名和密码', 'error')
    return
  }
  banSubmitting.value = true
  try {
    const resp = await fetch('/api/ban-custom', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': password,
      },
      body: JSON.stringify({ text }),
    })
    let data = {}
    try { data = await resp.json() } catch {}
    if (!resp.ok) {
      showToast(data.error || `请求失败（${resp.status}）`, 'error')
      return
    }
    if (!data.ok) {
      showToast(data.error || '添加失败', 'error')
      return
    }
    customList.value = data.list || []
    banTotalLoaded.value = (banTotalLoaded.value - banSrcStats.value.custom) + customList.value.length
    banSrcStats.value.custom = customList.value.length
    showToast('✅ 添加成功', 'success')
    closeBanDialog()
  } catch {
    showToast('网络错误，请检查连接后重试', 'error')
  } finally {
    banSubmitting.value = false
  }
}

function toggleBanManage() {
  banManageMode.value = !banManageMode.value
  banSelected.value = []
}

async function batchDeleteCustom() {
  if (banSelected.value.length === 0 || banDeleting.value) return
  // 弹密码验证（删除用独立密码 BAN_DELETE_PASSWORD，默认 123，与添加密码不同）
  const pwd = prompt(`⚠️ 即将删除 ${banSelected.value.length} 条自定义禁拍，请输入删除密码确认：`)
  if (!pwd) return
  banDeleting.value = true
  try {
    // 逐条 DELETE（后端支持单条，也可以一次发多条）
    for (const text of banSelected.value) {
      const resp = await fetch('/api/ban-custom', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': pwd,
        },
        body: JSON.stringify({ text }),
      })
      let data = {}
      try { data = await resp.json() } catch {}
      if (!resp.ok) {
        showToast(data.error || `删除失败（${resp.status}）`, 'error')
        break
      }
      if (!data.ok) {
        showToast(data.error || '删除失败', 'error')
        break
      }
      customList.value = data.list || customList.value.filter(t => t !== text)
    }
    showToast(`✅ 已删除 ${banSelected.value.length} 条`, 'success')
    banSelected.value = []
  } catch {
    showToast('网络错误，请稍后重试', 'error')
  } finally {
    banDeleting.value = false
  }
}

// ---------- URL 提取 ----------
async function copy(text, key) {
  const ok = await copyText(text)
  if (ok) {
    copied[key] = true
    showToast('已复制到剪贴板', 'success')
    setTimeout(() => { if (copied[key] === true) delete copied[key] }, 1600)
  } else {
    // 安卓部分 WebView（微信/支付宝内置浏览器等）会禁止程序化写入剪贴板，
    // 此时退回“手动长按复制”：弹出一个已选中的文本框，用户长按即可复制。
    showManualCopy(text)
  }
  return ok
}

// 跨平台可靠复制：
//  1) 优先异步剪贴板 API（iOS Safari / 现代 Android Chrome，需 HTTPS 安全上下文）
//  2) 失败降级到 execCommand —— 关键：安卓/iOS WebView 会忽略 opacity:0 的隐藏框，
//     必须把文本框放到屏幕外但保持“可见”(opacity:1) 并真正选中，复制才会生效。
async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch (_) {
      // 部分安卓 WebView 虽有 navigator.clipboard 但 writeText 抛错，继续走降级
    }
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.left = '0'
    ta.style.width = '1px'
    ta.style.height = '1px'
    ta.style.padding = '0'
    ta.style.margin = '0'
    ta.style.border = 'none'
    ta.style.outline = 'none'
    ta.style.boxShadow = 'none'
    ta.style.background = 'transparent'
    ta.style.opacity = '1'   // 不能用 0，否则安卓/微信 WebView 直接忽略导致复制失败
    ta.style.zIndex = '-1'
    ta.style.fontSize = '12px'
    ta.style.lineHeight = '12px'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch (_) {
    return false
  }
}

// 程序化复制被禁用时的兜底：露出可长按复制的文本框
function showManualCopy(text) {
  showToast('复制失败，请长按下方文本框手动复制', 'error')
  const wrap = document.createElement('div')
  wrap.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#fff;color:#111;padding:10px 12px;box-shadow:0 -2px 12px rgba(0,0,0,.18);border-top:1px solid #eee;'
  const ta = document.createElement('textarea')
  ta.value = text
  ta.readOnly = true
  ta.style.cssText = 'width:100%;height:88px;font-size:13px;line-height:1.45;border:1px solid #ddd;border-radius:8px;padding:8px;box-sizing:border-box;background:#fafafa;'
  wrap.appendChild(ta)
  document.body.appendChild(wrap)
  ta.focus()
  ta.select()
  setTimeout(() => ta.select(), 60)
  setTimeout(() => { if (wrap.parentNode) wrap.parentNode.removeChild(wrap) }, 4500)
}

const ADDR_DATA = {
  surnames: ['王','李','张','刘','陈','杨','赵','黄','周','吴','徐','孙','胡','朱','高','林','何','郭','马','罗','梁','宋','郑','谢','韩','唐','冯','于','董','萧','程','曹','袁','邓','许','傅','沈','曾','彭','吕','苏','卢','蒋','蔡','贾','丁','魏','薛','叶','阎','余'],
  names: ['伟','芳','秀英','娜','敏','静','丽','强','磊','军','洋','勇','艳','杰','娟','涛','明','超','秀兰','霞','平','刚','华','桂','芳','蓉','秀梅','秀菊','秀珍','秀荣','秀华','秀云','秀玉','秀芬','秀英'],
  community: ['阳光','花园','丽景','祥瑞','和谐','幸福','安康','富贵','宜居','温馨','家园','佳苑','华庭','雅苑','逸园','沁园','御园','尚城','名城','世家','公馆','国际','中心','广场','天地','时代','未来','梦想','星光','月光','春风','夏雨','秋实','冬韵','山水','湖景','海景','公园','森林','绿地'],
  shopAdj: ['新','好','优','佳','美','顺','兴','盛','昌','隆','福','禄','寿','喜','吉','祥','瑞','泰','安','康','宏','发','达','旺','福','贵','富','豪','雅','尚'],
  shopTypes: ['便利店','生鲜超市','服装店','鞋靴店','箱包店','美妆护肤品店','饰品店','文具店','书店','玩具店','母婴用品店','家电专卖店','手机数码店','眼镜店','药店','咖啡店','奶茶店','面包烘焙店','面馆','火锅店','快餐店','水果店','鲜花店','宠物店','理发店','美甲美睫店','干洗店','五金店','茶叶店','零食专营店'],
  phonePrefixes: ['140','143','160','161','164'],
}

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)] }

function generateRandomAddress() {
  if (!addrForm.fixedAddress.trim()) {
    showToast('请先填写固定地址', 'error')
    return
  }
  if (!addrForm.tailNumber.trim()) {
    showToast('请先填写手机尾号', 'error')
    return
  }

  const count = addrForm.multiNumber ? 6 : 1
  const list = []

  for (let i = 0; i < count; i++) {
    // 随机姓名（三字，确保名两个字不同）
    const surname = pick(ADDR_DATA.surnames)
    let n1, n2
    do {
      n1 = pick(ADDR_DATA.names)[0]
      n2 = pick(ADDR_DATA.names)[0]
    } while (n1 === n2)
    const name = `${surname}${n1}${n2}`

    // 随机地址
    let address
    if (addrForm.type === 'community') {
      const cm = pick(ADDR_DATA.community)
      const building = 1 + Math.floor(Math.random() * 50)
      const floor = 1 + Math.floor(Math.random() * 30)
      const unit = 1 + Math.floor(Math.random() * 20)
      const house = `${floor}${String(unit).padStart(2, '0')}`
      address = `${addrForm.fixedAddress} ${cm}小区${building}号楼${house}室`
    } else if (addrForm.type === 'building') {
      const building = 1 + Math.floor(Math.random() * 50)
      const floor = 1 + Math.floor(Math.random() * 30)
      const unit = 1 + Math.floor(Math.random() * 20)
      const house = `${floor}${String(unit).padStart(2, '0')}`
      address = `${addrForm.fixedAddress} ${building}号楼${house}室`
    } else {
      let c1, c2
      do {
        c1 = pick(ADDR_DATA.shopAdj)
        c2 = pick(ADDR_DATA.shopAdj)
      } while (c1 === c2)
      const type = pick(ADDR_DATA.shopTypes)
      address = `${addrForm.fixedAddress} ${c1}${c2}${type}`
    }

    // 随机手机号
    const prefix = pick(ADDR_DATA.phonePrefixes)
    const middle = 1000 + Math.floor(Math.random() * 9000)
    const phone = `${prefix}${middle}${addrForm.tailNumber}`

    // 去重检查
    const dup = list.some(x => x.name === name || x.address === address || x.phone === phone)
    if (dup) { i--; continue }

    list.push({ name, address, phone })
  }

  addrResults.value = list
  // 重置复制状态
  for (const k of Object.keys(addrCopied)) delete addrCopied[k]
  addrAllCopied.value = false
  showToast(`✅ 已生成 ${list.length} 组虚拟信息`, 'success')
}

async function copyAddrInfo(index) {
  const info = addrResults.value[index]
  const text = `姓名：${info.name}\n地址：${info.address}\n手机号：${info.phone}`
  const ok = await copy(text, `addr_${index}`)
  if (ok) {
    addrCopied[index] = true
    setTimeout(() => { delete addrCopied[index] }, 1600)
  }
}

async function copyAllAddrResults() {
  const text = addrResults.value.map((info, i) => {
    return `NO.${i + 1}  姓名：${info.name}\n地址：${info.address}\n手机号：${info.phone}`
  }).join('\n\n')
  const ok = await copy(text, 'addr_all')
  if (ok) {
    addrAllCopied.value = true
    setTimeout(() => { addrAllCopied.value = false }, 1600)
  }
}

function showToast(msg, type = 'success') {
  const id = ++toastId
  toasts.value.push({ id, msg, type })
  setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }, 2200)
}
</script>

<style>
/* 本组件基础样式复用 src/style.css 中的全局样式；
   Tab、查禁拍专属样式在 style.css 的 .tab-bar / .ban-* 区块中 */
</style>
