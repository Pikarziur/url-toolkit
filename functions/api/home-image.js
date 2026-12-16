// Cloudflare Pages Functions: /api/home-image
// 薯仔仔主页图片：公开读取（长缓存），仅持密码者可写，二进制存 Cloudflare KV。
//
// GET  /api/home-image?id=<hash>  → 返回图片二进制，带 1 年 immutable 缓存头
// POST /api/home-image            → Bearer <密码>，body:{ id, data:<base64(无 data: 前缀)> }
//
// 图片 id 是前端按内容算的 SHA-256 前 16 位：换图 → id 变 → URL 变 → 浏览器/CDN 旧缓存自动失效。
// 复用已绑定的 BAN_CUSTOM（与 home-config / ban-custom 同一个 KV），key 加前缀隔离，互不干扰。

const KV_PREFIX = 'homeimg_';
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

function imageResponse(bytes) {
  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable',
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

// id 只允许 8~64 位十六进制或字母数字，挡掉乱写 key / 路径穿越
function isValidId(id) {
  return typeof id === 'string' && /^[a-z0-9]{8,64}$/i.test(id);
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
      const id = new URL(request.url).searchParams.get('id') || '';
      if (!isValidId(id)) return json({ ok: false, error: '图片 id 无效' }, 400);
      const bytes = await kv.get(KV_PREFIX + id, 'arrayBuffer');
      if (!bytes) return json({ ok: false, error: '图片不存在' }, 404);
      return imageResponse(bytes);
    }

    if (request.method === 'POST') {
      if (!checkPassword(request, env)) return json({ ok: false, error: '密码错误' }, 401);
      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: '请求体需为 JSON' }, 400); }

      const id = body.id;
      const data = body.data;
      if (!isValidId(id)) return json({ ok: false, error: '图片 id 无效' }, 400);
      if (typeof data !== 'string' || !data.length) return json({ ok: false, error: '图片数据为空' }, 400);
      if (data.length > 10 * 1024 * 1024) return json({ ok: false, error: '图片过大（base64 超过 10MB）' }, 413);

      // base64 → 二进制。atob 在 Cloudflare Workers 运行时可用。
      let bytes;
      try {
        const bin = atob(data);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      } catch {
        return json({ ok: false, error: '图片数据不是合法 base64' }, 400);
      }

      await kv.put(KV_PREFIX + id, bytes);
      return json({ ok: true, url: '/api/home-image?id=' + id, bytes: bytes.length });
    }

    return json({ ok: false, error: '不支持的方法' }, 405);
  } catch (e) {
    return json({ ok: false, error: '服务器错误：' + (e.message || e) }, 500);
  }
}
