const crypto = require('crypto');
const { sql } = require('../lib/db');

// GET  /api/orders?no=TRK12345  -> order status for the customer
// POST /api/orders             -> create order, split into one sub-order per stall
module.exports = async (req, res) => {
  if (req.method === 'GET') {
    const no = String(req.query.no || '').toUpperCase();
    const [order] = await sql`
      SELECT id, order_no, customer_name, total_cents, payment_method, payment_status, created_at
      FROM orders WHERE order_no = ${no}`;
    if (!order) return res.status(404).json({ error: 'Pesanan tidak dijumpai' });
    const subs = await sql`
      SELECT ss.id, s.name AS stall, ss.status, ss.subtotal_cents
      FROM sub_orders ss JOIN stalls s ON s.id = ss.stall_id
      WHERE ss.order_id = ${order.id} ORDER BY s.name`;
    const items = await sql`
      SELECT oi.sub_order_id, oi.product_name, oi.qty
      FROM order_items oi JOIN sub_orders ss ON ss.id = oi.sub_order_id
      WHERE ss.order_id = ${order.id}`;
    return res.json({
      order,
      subs: subs.map(s => ({ ...s, items: items.filter(i => i.sub_order_id === s.id) }))
    });
  }

  if (req.method !== 'POST') return res.status(405).end();

  const { name, phone, payment, lines } = req.body || {};
  const method = payment === 'online' ? 'online' : 'counter';
  if (!name || !phone || !Array.isArray(lines) || !lines.length) {
    return res.status(400).json({ error: 'Data tidak lengkap' });
  }
  if (lines.some(l => !Number.isInteger(l.qty) || l.qty < 1 || l.qty > 50)) {
    return res.status(400).json({ error: 'Kuantiti tidak sah' });
  }

  // Prices come from the database, never from the browser
  const ids = [...new Set(lines.map(l => l.productId))];
  const products = await sql`
    SELECT id, stall_id, name, price_cents FROM products
    WHERE id = ANY(${ids}::uuid[]) AND is_active AND is_available`;
  if (products.length !== ids.length) {
    return res.status(400).json({ error: 'Ada produk yang tidak lagi tersedia' });
  }
  const byId = Object.fromEntries(products.map(p => [p.id, p]));

  // Group lines by stall -> one sub-order per stall
  const groups = {};
  let total = 0;
  for (const l of lines) {
    const p = byId[l.productId];
    const lineTotal = p.price_cents * l.qty;
    total += lineTotal;
    (groups[p.stall_id] ||= { subId: crypto.randomUUID(), subtotal: 0, items: [] });
    groups[p.stall_id].subtotal += lineTotal;
    groups[p.stall_id].items.push({ p, qty: l.qty, lineTotal });
  }

  const orderId = crypto.randomUUID();
  const orderNo = 'TRK' + String(Math.floor(10000 + Math.random() * 89999));

  const ops = [
    sql.query(
      `INSERT INTO orders (id, order_no, customer_name, customer_phone, total_cents, payment_method, payment_status)
       VALUES ($1,$2,$3,$4,$5,$6,'unpaid')`,
      [orderId, orderNo, String(name).slice(0, 100), String(phone).slice(0, 30), total, method])
  ];
  for (const [stallId, g] of Object.entries(groups)) {
    ops.push(sql.query(
      `INSERT INTO sub_orders (id, order_id, stall_id, subtotal_cents) VALUES ($1,$2,$3,$4)`,
      [g.subId, orderId, stallId, g.subtotal]));
    for (const it of g.items) {
      ops.push(sql.query(
        `INSERT INTO order_items (sub_order_id, product_id, product_name, unit_price_cents, qty, line_total_cents)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [g.subId, it.p.id, it.p.name, it.p.price_cents, it.qty, it.lineTotal]));
    }
  }
  await sql.transaction(ops);

  res.status(201).json({ order_no: orderNo, total_cents: total });
};
