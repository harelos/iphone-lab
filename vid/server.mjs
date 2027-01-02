// A small stand-in for the player's server: one film in four sizes, over a shared slow line.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const D = path.resolve('vid'), P = path.join(D, 'pub'), logs = [];
let KBPS = 1300, RTT = 250, free = 0;
const sizes = [240, 360, 480].map((h) => ({ h, ready: true, bytes: fs.statSync(path.join(P, `v${h}.mp4`)).size }));
const row = (src) => ({ src, ok: true, key: 'k'.repeat(4) + String(src).replace(/\D/g, '').padStart(28, '0'), file: 'x.mp4', bytes: 79e6, duration: 43, width: 1080, height: 1920, audio: true, copy: { ready: true, bytes: fs.statSync(path.join(P, 'v720.mp4')).size }, light: {}, stream: false, sizes, strip: null, notes: [], shots: '' });
const slow = async (res, buf) => { for (let i = 0; i < buf.length && !res.destroyed; i += 8192) { const b = buf.subarray(i, i + 8192), now = Date.now(); free = Math.max(now, free) + b.length * 8 / KBPS; await new Promise((r) => setTimeout(r, Math.max(0, free - Date.now()))); res.write(b); } res.end(); };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), body = await new Promise((r) => { let s = ''; req.on('data', (d) => (s += d)); req.on('end', () => r(s)); });
  const j = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.pathname === '/net') { KBPS = +u.searchParams.get('kbps'); RTT = +u.searchParams.get('rtt'); free = 0; return j({ KBPS, RTT }); }
  if (u.pathname === '/logs') return j(logs.splice(0));
  if (u.pathname === '/log' || u.pathname === '/api/video-life') { try { logs.push({ at: Date.now(), ...JSON.parse(body) }); } catch {} return j({}); }
  await new Promise((r) => setTimeout(r, RTT));
  if (u.pathname === '/api/review/list') return j({ videos: JSON.parse(body).srcs.map(row) });
  if (u.pathname === '/api/thumb') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(fs.readFileSync(path.join(P, 'poster.jpg'))); }
  if (u.pathname === '/api/review/video') {
    const b = fs.readFileSync(path.join(P, `v${u.searchParams.get('h') || 720}.mp4`)), m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let s = 0, e = b.length - 1, c = 200; const h = { 'Content-Type': 'video/mp4', ETag: '"w' + b.length + '"', 'Cache-Control': 'private, max-age=31536000, immutable', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" };
    if (m) { s = m[1] ? +m[1] : b.length - +m[2]; if (m[1] && m[2]) e = Math.min(+m[2], e); c = 206; h['Content-Range'] = `bytes ${s}-${e}/${b.length}`; }
    logs.push({ at: Date.now(), req: u.search.slice(0, 20), range: req.headers.range || '', ua: (req.headers['user-agent'] || '').slice(0, 30) });
    res.writeHead(c, { ...h, 'Content-Length': e - s + 1 }); return slow(res, b.subarray(s, e + 1));
  }
  const f = { '/': 'page.html', '/player.js': 'player.js', '/player.css': 'player.css', '/old.js': 'old.js' }[u.pathname];
  if (f && fs.existsSync(path.join(D, f))) { res.writeHead(200, { 'Content-Type': f.endsWith('js') ? 'text/javascript' : f.endsWith('css') ? 'text/css' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(path.join(D, f))); }
  res.writeHead(404); res.end();
}).listen(+(process.env.PORT||8099), '127.0.0.1');
