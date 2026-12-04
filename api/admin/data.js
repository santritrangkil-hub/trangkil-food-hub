const { sql } = require('../../lib/db');
const { requireAdmin } = require('../../lib/auth');

// GET -> everything the admin dashboard needs (login required)
module.exports = async (req, res) => {
  if (!requireAdmin(req, res)) return;

  const stalls = await sql`
    SELECT id, slug, name, description, contact_phone, opening_hours, image_url, is_active
    FROM stalls ORDER BY name`;
  const products = await sql`
    SELECT id, stall_id, name, description, price_cents, image_url, is_available, is_active, sort_order
    FROM products ORDER BY name`;
  const orders = await sql`
    SELECT o.id, o.order_no, o.customer_name, o.customer_phone, o.total_cents,
           o.payment_method, o.payment_status, o.created_at,
           COALESCE(json_agg(json_build_object('id', ss.id, 'stall', s.name, 'status', ss.status,
             'subtotal_cents', ss.subtotal_cents) ORDER BY s.name) FILTER (WHERE ss.id IS NOT NULL), '[]') AS subs
    FROM orders o
    LEFT JOIN sub_orders ss ON ss.order_id = o.id
    LEFT JOIN stalls s ON s.id = ss.stall_id
    GROUP BY o.id
    ORDER BY o.created_at DESC
    LIMIT 100`;
  const ads = await sql`SELECT * FROM ads ORDER BY created_at DESC`;

  res.setHeader('Cache-Control', 'no-store');
  res.json({ stalls, products, orders, ads });
};
