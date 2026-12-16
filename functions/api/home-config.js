// Cloudflare Pages Functions: /api/home-config
// 薯仔仔主页配置：所有人可读，仅持密码者可写，数据存 Cloudflare KV。
//
// GET  → 公开返回当前配置 { ok:true, config:{title, modules:[...]} }
// POST → 校验 Authorization: Bearer <密码>
//          body.verify === true  → 只校验密码（进编辑模式时用）
//          否则 body.config      → 把配置写入 KV（发布）
//
// 密码写在服务端文件里 —— 这个函数只在 Cloudflare 服务器运行，代码不会下发到浏览器，
// 所以访问者查看网页源代码看不到密码。可用环境变量 HOME_WRITE_PASSWORD 覆盖。
//
// 需要：在 Cloudflare Pages 绑定一个 KV namespace 到变量名 BAN_CUSTOM（项目里禁拍自定义功能已在用）

const KV_KEY = 'home_config_v1';
const ADMIN_PASSWORD = 'Szz999110';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function checkPassword(request, env) {
  const expected = env.HOME_WRITE_PASSWORD || ADMIN_PASSWORD;
  const auth = request.headers.get('Authorization') || '';
  const provided = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return provided === expected;
}

async function readConfig(kv) {
  const raw = await kv.get(KV_KEY);
  if (!raw) return null;   // 从未发布过
  try {
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const kv = env.BAN_CUSTOM || env.HOME_CONFIG;
  if (!kv) return json({ ok: false, error: 'KV namespace 未绑定（需要 BAN_CUSTOM 或 HOME_CONFIG）' }, 500);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  try {
    if (request.method === 'GET') {
      const config = await readConfig(kv);
      return json({ ok: true, config });
    }

    if (request.method === 'POST') {
      if (!checkPassword(request, env)) return json({ ok: false, error: '密码错误' }, 401);

      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: '请求体需为 JSON' }, 400); }

      // 仅校验密码（进编辑模式）
      if (body.verify === true) return json({ ok: true });

      // 发布配置
      const config = body.config;
      if (!config || typeof config !== 'object' || !Array.isArray(config.modules)) {
        return json({ ok: false, error: '配置格式无效' }, 400);
      }
      const size = JSON.stringify(config).length;
      if (size > 20 * 1024 * 1024) return json({ ok: false, error: '配置过大（超过 20MB）' }, 413);

      await kv.put(KV_KEY, JSON.stringify(config));
      return json({ ok: true, savedAt: Date.now() });
    }

    return json({ ok: false, error: '不支持的方法' }, 405);
  } catch (e) {
    return json({ ok: false, error: '服务器错误：' + (e.message || e) }, 500);
  }
}
