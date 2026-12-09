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
    const ua = String(req.headers['user-agent'] || '');
    const device_type = /mobile|android|iphone|ipad/i.test(ua) ? 'Mobile' : 'Desktop';
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const referrer = String(body.ref || req.headers.referer || '').slice(0, 180);
    const visitor_id = String(body.vid || '').slice(0, 80);

    await fetch(`${sbUrl}/rest/v1/invite_views`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ device_type, referrer, visitor_id })
    }).catch(() => {});

    return res.status(200).json({ ok: true });
  }

  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const r = await fetch(`${sbUrl}/rest/v1/invite_card?id=eq.main&select=*`, { headers });
  if (!r.ok) return res.status(502).json({ error: 'Fetch failed' });
  const rows = await r.json();
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=120');
  return res.status(200).json(rows[0] || {});
}
