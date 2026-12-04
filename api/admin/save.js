const crypto = require('crypto');
const { sql } = require('../../lib/db');
const { requireAdmin } = require('../../lib/auth');

const SUB_STATUS = ['diterima', 'sedang_disediakan', 'siap', 'diambil', 'dibatalkan'];
const AD_STATUS = ['pending', 'approved', 'rejected', 'expired'];

async function audit(action, entity, entityId, details) {
  await sql`INSERT INTO audit_log (actor, action, entity, entity_id, details)
            VALUES ('admin', ${action}, ${entity}, ${entityId}, ${JSON.stringify(details)}::jsonb)`;
}

// POST {action, ...} -> all admin edits go through here (login required)
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  if (!requireAdmin(req, res)) return;

  const b = req.body || {};

  if (b.action === 'stall') {
    const active = b.is_active !== false;
    if (b.id) {
      await sql`UPDATE stalls SET name=${b.name}, description=${b.description || null},
                contact_phone=${b.contact_phone || null}, opening_hours=${b.opening_hours || null},
                image_url=${b.image_url || null}, is_active=${active}, updated_at=now()
                WHERE id=${b.id}`;
      await audit('update', 'stall', b.id, b);
    } else {
      const slug = String(b.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || crypto.randomUUID();
      await sql`INSERT INTO stalls (slug, name, description, contact_phone, opening_hours, image_url, is_active)
                VALUES (${slug}, ${b.name}, ${b.description || null}, ${b.contact_phone || null},
                        ${b.opening_hours || null}, ${b.image_url || null}, ${active})`;
      await audit('create', 'stall', slug, b);
    }
    return res.json({ ok: true });
  }

  if (b.action === 'product') {
    const price = Number(b.price_cents);
    if (!Number.isInteger(price) || price < 0) return res.status(400).json({ error: 'Harga tidak sah' });
    const available = b.is_available !== false;
    const active = b.is_active !== false;
    if (b.id) {
      await sql`UPDATE products SET name=${b.name}, description=${b.description || null},
                price_cents=${price}, image_url=${b.image_url || null}, is_available=${available},
                is_active=${active}, sort_order=${Number(b.sort_order) || 0}, updated_at=now()
                WHERE id=${b.id}`;
      await audit('update', 'product', b.id, b);
    } else {
      const [row] = await sql`INSERT INTO products (stall_id, name, description, price_cents, image_url,
                is_available, is_active, sort_order)
                VALUES (${b.stall_id}, ${b.name}, ${b.description || null}, ${price}, ${b.image_url || null},
                        ${available}, ${active}, ${Number(b.sort_order) || 0})
                RETURNING id`;
      await audit('create', 'product', row.id, b);
    }
    return res.json({ ok: true });
  }

  if (b.action === 'sub_status') {
    if (!SUB_STATUS.includes(b.status)) return res.status(400).json({ error: 'Status tidak sah' });
    await sql`UPDATE sub_orders SET status=${b.status}, updated_at=now() WHERE id=${b.id}`;
    await audit('status', 'sub_order', b.id, { status: b.status });
    return res.json({ ok: true });
  }

  if (b.action === 'payment_status') {
    if (!['unpaid', 'paid', 'failed', 'refunded'].includes(b.status)) return res.status(400).json({ error: 'Status tidak sah' });
    await sql`UPDATE orders SET payment_status=${b.status}, updated_at=now() WHERE id=${b.id}`;
    await audit('payment', 'order', b.id, { status: b.status });
    return res.json({ ok: true });
  }

  if (b.action === 'ad_status') {
    if (!AD_STATUS.includes(b.status)) return res.status(400).json({ error: 'Status tidak sah' });
    await sql`UPDATE ads SET status=${b.status} WHERE id=${b.id}`;
    await audit('ad_status', 'ad', b.id, { status: b.status });
    return res.json({ ok: true });
  }

  return res.status(400).json({ error: 'Tindakan tidak dikenali' });
};
