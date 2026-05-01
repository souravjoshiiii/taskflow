const parseCookies = (req, res, next) => {
  req.cookies = {};
  const header = req.headers.cookie;

  if (header) {
    header.split(';').forEach((cookie) => {
      const [rawName, ...rawValue] = cookie.trim().split('=');
      if (!rawName) return;
      req.cookies[rawName] = decodeURIComponent(rawValue.join('=') || '');
    });
  }

  res.cookie = (name, value, options = {}) => {
    const parts = [`${name}=${encodeURIComponent(value)}`];
    if (options.maxAge) parts.push(`Max-Age=${Math.floor(options.maxAge / 1000)}`);
    if (options.httpOnly) parts.push('HttpOnly');
    if (options.secure) parts.push('Secure');
    if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);
    parts.push(`Path=${options.path || '/'}`);
    res.append('Set-Cookie', parts.join('; '));
  };

  res.clearCookie = (name) => {
    res.append('Set-Cookie', `${name}=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/`);
  };

  next();
};

module.exports = parseCookies;
