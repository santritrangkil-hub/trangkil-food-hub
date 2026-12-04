const { sql } = require('../lib/db');

// Public: stalls and available products for the customer site
module.exports = async (req, res) => {
  const stalls = await sql`
    SELECT slug, name, description, opening_hours, contact_phone, image_url
    FROM stalls WHERE is_active
    ORDER BY (slug = 'trangkil-coffee') DESC, name`;
  const products = await sql`
    SELECT p.id, s.slug AS stall, p.name, p.description, p.price_cents, p.image_url, p.is_available
    FROM products p JOIN stalls s ON s.id = p.stall_id
    WHERE p.is_active AND s.is_active
    ORDER BY p.sort_order, p.name`;
  res.setHeader('Cache-Control', 'no-store');
  res.json({ stalls, products });
};
