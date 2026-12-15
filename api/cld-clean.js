// Vercel serverless function: Cloudinary-র ছবির তালিকা আনে ও (অনুমতি পেলে) মোছে।
// Environment Variables (Vercel > Settings > Environment Variables):
//   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET,
//   FIREBASE_API_KEY (Firebase web apiKey), ADMIN_EMAILS (কমা দিয়ে, ঐচ্ছিক)
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    // ১) শুধু লগইন করা এডমিন
    const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!tok) return res.status(401).json({ error: 'লগইন দরকার' });
    const fk = process.env.FIREBASE_API_KEY;
    if (!fk) return res.status(500).json({ error: 'FIREBASE_API_KEY সেট করা নেই' });
    const lk = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + fk, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: tok })
    });
    const lj = await lk.json().catch(() => ({}));
    const user = lj.users && lj.users[0];
    if (!lk.ok || !user) return res.status(401).json({ error: 'টোকেন সঠিক নয়' });
    const allow = (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (allow.length && !allow.includes((user.email || '').toLowerCase())) return res.status(403).json({ error: 'অনুমতি নেই' });

    const E = process.env, pick = (...n) => { for (const k of n) if (E[k]) return E[k]; return ''; };
    // নাম যা-ই দেওয়া থাকুক (প্রচলিত কয়েকটা নাম মিলিয়ে দেখে); ক্লাউড নাম না থাকলে আপনার সাইটেরটাই (vapfnr6g)
    const cloud = pick('CLOUDINARY_CLOUD_NAME', 'CLOUD_NAME', 'CLOUDINARY_NAME', 'CLD_CLOUD_NAME') || 'vapfnr6g';
    const key = pick('CLOUDINARY_API_KEY', 'CLOUDINARY_KEY', 'CLD_API_KEY', 'CLOUDINARY_APIKEY', 'API_KEY');
    const sec = pick('CLOUDINARY_API_SECRET', 'CLOUDINARY_SECRET', 'CLD_API_SECRET', 'CLOUDINARY_APISECRET', 'API_SECRET');
    if (!cloud || !key || !sec) return res.status(500).json({ error: 'Cloudinary API Key/Secret Vercel-এ পাওয়া যায়নি (নাম: CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)' });
    const auth = 'Basic ' + Buffer.from(key + ':' + sec).toString('base64');
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    // ২) তালিকা (৫০০টা করে; cursor দিয়ে পরের পেজ)
    if (b.action === 'list') {
      const u = new URL(`https://api.cloudinary.com/v1_1/${cloud}/resources/image/upload`);
      u.searchParams.set('max_results', '500');
      if (b.cursor) u.searchParams.set('next_cursor', String(b.cursor));
      const r = await fetch(u, { headers: { Authorization: auth } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(502).json({ error: 'Cloudinary: ' + ((j.error && j.error.message) || 'HTTP ' + r.status) });
      const now = Date.now();
      const items = (j.resources || []).map((x) => ({
        id: x.public_id, bytes: x.bytes || 0, created: x.created_at || '',
        recent: x.created_at ? now - new Date(x.created_at).getTime() < 15 * 60 * 1000 : false   // ১৫ মিনিটের মধ্যে আপলোড: চলমান ইম্পোর্ট হতে পারে, বাদ থাকবে
      }));
      return res.status(200).json({ ok: true, items, next: j.next_cursor || null });
    }

    // ৩) মোছা (একবারে সর্বোচ্চ ১০০টা)
    if (b.action === 'delete') {
      const ids = Array.isArray(b.ids) ? b.ids.map(String).filter(Boolean) : [];
      if (!ids.length) return res.status(400).json({ error: 'কিছু দেওয়া হয়নি' });
      if (ids.length > 100) return res.status(400).json({ error: 'একবারে সর্বোচ্চ ১০০টা' });
      if (b.confirm !== 'DELETE') return res.status(400).json({ error: 'নিশ্চিতকরণ নেই' });
      const body = new URLSearchParams(); ids.forEach((i) => body.append('public_ids[]', i)); body.set('invalidate', 'true');
      const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/resources/image/upload`, {
        method: 'DELETE', headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' }, body
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(502).json({ error: 'Cloudinary: ' + ((j.error && j.error.message) || 'HTTP ' + r.status) });
      const d = j.deleted || {}; let ok = 0, nf = 0;
      Object.values(d).forEach((v) => { if (v === 'deleted') ok++; else nf++; });
      return res.status(200).json({ ok: true, deleted: ok, other: nf });
    }
    return res.status(400).json({ error: 'অজানা কাজ' });
  } catch (e) { return res.status(500).json({ error: String(e.message || e) }); }
};
