/* PRISM Archive Media Cache Service Worker (Cache-First for /assets/** with HTTP 206 Range support) */
const CACHE_NAME = 'prism-media-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('prism-media-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function buildRangeResponse(cachedResponse, rangeHeader) {
  const buf = await cachedResponse.arrayBuffer();
  const total = buf.byteLength;
  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader || '');
  if (!match) {
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': cachedResponse.headers.get('Content-Type') || 'application/octet-stream',
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes',
      },
    });
  }
  const start = match[1] ? parseInt(match[1], 10) : 0;
  const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` },
    });
  }
  const sliced = buf.slice(start, end + 1);
  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cachedResponse.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(sliced.byteLength),
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode === 'navigate') return;

  const url = new URL(req.url);
  const isLocalAsset = url.origin === self.location.origin && url.pathname.startsWith('/assets/');
  const isPbMedia = /\/api\/files\/.*\.(?:webp|png|jpg|jpeg|gif|mp4|webm|mp3|wav|ogg|m4a)$/i.test(url.pathname);
  if (!isLocalAsset && !isPbMedia) return;

  const rangeHeader = req.headers.get('range');

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cacheKey = new Request(url.href, { method: 'GET' });
      const cached = await cache.match(cacheKey);

      if (cached) {
        if (rangeHeader) {
          return buildRangeResponse(cached, rangeHeader);
        }
        return cached;
      }

      // 首次未命中：若为 Range 请求则透传网络；普通 GET 请求拉取完整 200 响应并落盘缓存
      if (rangeHeader) {
        return fetch(req);
      }

      const netRes = await fetch(req);
      if (netRes && netRes.ok && netRes.status === 200) {
        cache.put(cacheKey, netRes.clone()).catch(() => {});
      }
      return netRes;
    })()
  );
});
