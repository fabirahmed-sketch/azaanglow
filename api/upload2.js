// ২য় ImageKit একাউন্টে ছবি আপলোডের সার্ভার ফাংশন (Vercel: api/upload2.js)
// Vercel → Settings → Environment Variables এ এগুলো দিন:
//   IK2_PRIVATE_KEY  = নতুন ImageKit একাউন্টের Private Key
//   FIREBASE_API_KEY = firebase-config.js এর apiKey
//   ADMIN_EMAIL      = fabirahmed@gmail.com (না দিলে এটাই ধরা হবে)
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') return res.status(405).end(JSON.stringify({ error: 'POST only' }));
  try {
    const PK = process.env.IK2_PRIVATE_KEY, FK = process.env.FIREBASE_API_KEY;
    const ADMIN = (process.env.ADMIN_EMAIL || 'fabirahmed@gmail.com').toLowerCase();
    if (!PK) return res.status(500).end(JSON.stringify({ error: 'IK2_PRIVATE_KEY সেট করা নেই' }));
    if (!FK) return res.status(500).end(JSON.stringify({ error: 'FIREBASE_API_KEY সেট করা নেই' }));
    const tk = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (!tk) return res.status(401).end(JSON.stringify({ error: 'টোকেন নেই' }));
    const who = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FK, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: tk }) });
    const wj = await who.json();
    const email = wj && wj.users && wj.users[0] && String(wj.users[0].email || '').toLowerCase();
    if (!who.ok || email !== ADMIN) return res.status(403).end(JSON.stringify({ error: 'অনুমতি নেই' }));

    let body = req.body; if (typeof body === 'string') body = JSON.parse(body);
    const file = body.url || body.file;
    if (!file) return res.status(400).end(JSON.stringify({ error: 'file/url নেই' }));
    const fd = new FormData();
    fd.append('file', file);
    fd.append('fileName', body.fileName || ('azaan-' + Date.now() + '.jpg'));
    fd.append('useUniqueFileName', 'true');
    const up = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
      method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(PK + ':').toString('base64') }, body: fd });
    const j = await up.json().catch(() => ({}));
    if (!up.ok || !j.url) return res.status(502).end(JSON.stringify({ error: j.message || ('ImageKit HTTP ' + up.status) }));
    return res.status(200).end(JSON.stringify({ url: j.url }));
  } catch (e) { return res.status(500).end(JSON.stringify({ error: String(e.message || e) })); }
};
