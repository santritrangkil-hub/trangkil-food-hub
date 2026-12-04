const { sql } = require('../lib/db');

// GET  /api/ads -> approved ads running today (public)
// POST /api/ads -> advertiser submission, saved as "pending" for approval
module.exports = async (req, res) => {
  if (req.method === 'GET') {
    const ads = await sql`
      SELECT id, slot, company_name, headline, tagline, image_url, target_url
      FROM ads WHERE status = 'approved' AND CURRENT_DATE BETWEEN starts_on AND ends_on`;
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ads });
  }

  if (req.method !== 'POST') return res.status(405).end();

  const b = req.body || {};
  const slots = ['home_1', 'home_2', 'home_3'];
  if (!b.company_name || !b.contact_email || !b.headline || !slots.includes(b.slot) || !b.starts_on || !b.ends_on) {
    return res.status(400).json({ error: 'Maklumat iklan tidak lengkap' });
  }
  if (b.ends_on < b.starts_on) return res.status(400).json({ error: 'Tarikh tamat sebelum tarikh mula' });

  await sql`
    INSERT INTO ads (company_name, contact_name, contact_email, contact_phone, headline, tagline,
                     image_url, target_url, slot, starts_on, ends_on, status)
    VALUES (${String(b.company_name).slice(0,120)}, ${b.contact_name || null}, ${String(b.contact_email).slice(0,120)},
            ${b.contact_phone || null}, ${String(b.headline).slice(0,120)}, ${b.tagline || null},
            ${b.image_url || null}, ${b.target_url || null}, ${b.slot}, ${b.starts_on}, ${b.ends_on}, 'pending')`;

  res.status(201).json({ ok: true });
};
