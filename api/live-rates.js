export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/USD');
    if (!response.ok) throw new Error('Upstream FX API error');
    const data = await response.json();
    // Convert rates (1 USD = X local) into usdRate (1 local = Y USD)
    const usdPerUnit = {};
    if (data && data.rates) {
      for (const [code, perUsd] of Object.entries(data.rates)) {
        if (perUsd > 0) usdPerUnit[code] = 1 / perUsd;
      }
    }
    return res.status(200).json({
      source: 'live-open-er-api',
      updatedAt: data.time_last_update_utc || new Date().toISOString(),
      taxYear: '2026',
      usdPerUnit
    });
  } catch (err) {
    return res.status(200).json({
      source: 'built-in-2026-reference',
      updatedAt: new Date().toISOString(),
      taxYear: '2026',
      usdPerUnit: null
    });
  }
}
