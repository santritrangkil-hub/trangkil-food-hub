const crypto = require('crypto');

// Single admin account. Password and secret come from Vercel env vars.
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', process.env.SESSION_SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}

function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const good = crypto.createHmac('sha256', process.env.SESSION_SECRET).update(body).digest('base64url');
  if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
  return payload.exp > Date.now() ? payload : null;
}

function getCookie(req, name) {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}

function requireAdmin(req, res) {
  const session = verify(getCookie(req, 'trk_admin'));
  if (!session) {
    res.status(401).json({ error: 'Log masuk diperlukan' });
    return null;
  }
  return session;
}

function passwordOk(input) {
  const a = Buffer.from(String(input || ''));
  const b = Buffer.from(process.env.ADMIN_PASSWORD || '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { sign, verify, getCookie, requireAdmin, passwordOk };
