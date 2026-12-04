const { passwordOk, sign } = require('../../lib/auth');

// POST {password} -> login. POST {logout:true} -> logout.
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();

  if (req.body && req.body.logout) {
    res.setHeader('Set-Cookie', 'trk_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');
    return res.json({ ok: true });
  }

  if (!passwordOk(req.body && req.body.password)) {
    return res.status(401).json({ error: 'Kata laluan salah' });
  }
  const token = sign({ exp: Date.now() + 12 * 3600 * 1000 });
  res.setHeader('Set-Cookie', `trk_admin=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`);
  res.json({ ok: true });
};
