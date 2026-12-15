// ২য় ImageKit একাউন্টের ইউসেজ (বান্ডউইথ/স্টোরেজ) — Vercel: api/usage2.js
// Environment Variables: IK2_PRIVATE_KEY, FIREBASE_API_KEY, ADMIN_EMAIL (ঐচ্ছিক)
// লিমিট বদলাতে চাইলে (ঐচ্ছিক): IK2_BW_LIMIT_GB (ডিফল্ট 20), IK2_STORAGE_LIMIT_GB (ডিফল্ট 3)
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Content-Type', 'application/json');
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

    const now = new Date(), pad = n => String(n).padStart(2, '0');
    const start = now.getUTCFullYear() + '-' + pad(now.getUTCMonth() + 1) + '-01';
    const end = now.getUTCFullYear() + '-' + pad(now.getUTCMonth() + 1) + '-' + pad(now.getUTCDate());
    const r = await fetch('https://api.imagekit.io/v1/accounts/usage?startDate=' + start + '&endDate=' + end, {
      headers: { Authorization: 'Basic ' + Buffer.from(PK + ':').toString('base64') } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).end(JSON.stringify({ error: j.message || ('ImageKit HTTP ' + r.status) }));
    return res.status(200).end(JSON.stringify({
      since: start,
      bandwidthBytes: j.bandwidthBytes || 0,
      storageBytes: (j.mediaLibraryStorageBytes || 0) + (j.originalCacheStorageBytes || 0),
      bwLimitGB: +process.env.IK2_BW_LIMIT_GB || 20,
      storageLimitGB: +process.env.IK2_STORAGE_LIMIT_GB || 3
    }));
  } catch (e) { return res.status(500).end(JSON.stringify({ error: String(e.message || e) })); }
};
