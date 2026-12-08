export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!sbUrl || !sbKey) return res.status(500).json({ error: 'Config missing' });

  const r = await fetch(
    `${sbUrl}/rest/v1/invite_card?id=eq.main&select=*`,
    {
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`
      }
    }
  );
  if (!r.ok) return res.status(502).json({ error: 'Fetch failed' });
  const rows = await r.json();
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=120');
  return res.status(200).json(rows[0] || {});
}
