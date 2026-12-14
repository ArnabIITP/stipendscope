export default async function handler(req, res) {
  const { lat, lon } = req.query || {};
  if (!lat || !lon) {
    return res.status(400).json({ error: 'Missing lat/lon' });
  }
  try {
    const endpoint = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='
      + encodeURIComponent(lat) + '&longitude=' + encodeURIComponent(lon) + '&localityLanguage=en';
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error('Reverse geocode error');
    const data = await response.json();
    return res.status(200).json({
      country: (data.countryCode || '').toUpperCase() || null,
      city: data.city || data.locality || data.principalSubdivision || null
    });
  } catch (e) {
    return res.status(200).json({ country: null, city: null });
  }
}
