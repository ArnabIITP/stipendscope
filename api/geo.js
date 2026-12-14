export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const country = (req.headers['x-vercel-ip-country'] || '').toUpperCase() || null;
  const city = req.headers['x-vercel-ip-city'] ? decodeURIComponent(req.headers['x-vercel-ip-city']) : null;
  return res.status(200).json({ country, city });
}
