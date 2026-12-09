const REGION_NAMES_IN = {
  UP: 'Uttar Pradesh',
  MH: 'Maharashtra',
  DL: 'Delhi',
  BR: 'Bihar',
  MP: 'Madhya Pradesh',
  RJ: 'Rajasthan',
  GJ: 'Gujarat',
  WB: 'West Bengal',
  KA: 'Karnataka',
  TN: 'Tamil Nadu',
  TS: 'Telangana',
  TG: 'Telangana',
  AP: 'Andhra Pradesh',
  HR: 'Haryana',
  PB: 'Punjab',
  UK: 'Uttarakhand',
  UT: 'Uttarakhand',
  JH: 'Jharkhand',
  CT: 'Chhattisgarh',
  CG: 'Chhattisgarh',
  OR: 'Odisha',
  OD: 'Odisha',
  AS: 'Assam',
  KL: 'Kerala',
  HP: 'Himachal Pradesh',
  JK: 'Jammu & Kashmir',
  GA: 'Goa'
};

function cleanGeoHeader(val) {
  if (!val) return '';
  try {
    return decodeURIComponent(String(val)).replace(/\+/g, ' ').trim();
  } catch (e) {
    return String(val).trim();
  }
}

export default async function handler(req, res) {
  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!sbUrl || !sbKey) return res.status(500).json({ error: 'Config missing' });

  const headers = {
    apikey: sbKey,
    Authorization: `Bearer ${sbKey}`,
    'Content-Type': 'application/json'
  };

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const ua = String(req.headers['user-agent'] || '');
    const device_type = /mobile|android|iphone|ipad/i.test(ua) ? 'Mobile' : 'Desktop';
    const referrer = String(body.ref || req.headers.referer || '').slice(0, 180);
    const visitor_id = String(body.vid || '').slice(0, 80);

    const country = cleanGeoHeader(req.headers['x-vercel-ip-country']).slice(0, 40);
    const rawRegion = cleanGeoHeader(req.headers['x-vercel-ip-country-region']).toUpperCase();
    const region = (country === 'IN' && REGION_NAMES_IN[rawRegion]
      ? REGION_NAMES_IN[rawRegion]
      : rawRegion
    ).slice(0, 80);
    const city = cleanGeoHeader(req.headers['x-vercel-ip-city']).slice(0, 80);

    const ins = await fetch(`${sbUrl}/rest/v1/invite_views`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({
        device_type,
        referrer,
        visitor_id,
        country,
        region,
        city
      })
    });

    if (!ins.ok) {
      const errTxt = await ins.text().catch(() => '');
      return res.status(500).json({ ok: false, error: errTxt });
    }
    return res.status(200).json({ ok: true });
  }

  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const r = await fetch(`${sbUrl}/rest/v1/invite_card?id=eq.main&select=*`, { headers });
  if (!r.ok) return res.status(502).json({ error: 'Fetch failed' });
  const rows = await r.json();
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=120');
  return res.status(200).json(rows[0] || {});
}
