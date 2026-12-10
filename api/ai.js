export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const apiKey = process.env.GEMINI_API_KEY;
  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!apiKey || !sbUrl || !sbKey) {
    return res.status(500).json({ error: 'Server config missing' });
  }

  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: 'Login zaroori hai' });

  const sbHeaders = {
    apikey: sbKey,
    Authorization: `Bearer ${sbKey}`,
    'Content-Type': 'application/json'
  };

  const userRes = await fetch(`${sbUrl}/auth/v1/user`, {
    headers: { apikey: sbKey, Authorization: `Bearer ${token}` }
  });
  if (!userRes.ok) return res.status(401).json({ error: 'Session expire ho gaya' });
  const authUser = await userRes.json();
  const uid = authUser.id;

  const todayIST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const uRowRes = await fetch(
    `${sbUrl}/rest/v1/users?id=eq.${encodeURIComponent(uid)}&select=ai_credits,ai_credits_date`,
    { headers: sbHeaders }
  );
  const uRows = uRowRes.ok ? await uRowRes.json() : [];
  const uRow = uRows[0];
  if (!uRow) return res.status(403).json({ error: 'Access nahi hai' });

  const currentLeft = uRow.ai_credits_date < todayIST ? 10 : Math.max(0, Number(uRow.ai_credits ?? 0));
  if (currentLeft <= 0) {
    return res.status(429).json({
      error: 'आपका क्रेडिट ख़त्म हो चुका है, कृपया कल दुबारा ट्राई करें।',
      credits: 0
    });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
  const contextText = String(body.context || '').slice(0, 9000);
  if (!history.length) return res.status(400).json({ error: 'Sawal likhein' });

  let model = 'gemini-3.5-flash-lite';
  let basePrompt = [
    'Tum AI Saathi ho, Vivah 2027 family wedding planner ke smart assistant aur action agent.',
    'Jawab seedha, garamjoshi se aur practical Hinglish/Hindi mein do (user ki bhasha mirror karo). Rupees ₹ mein rakho. Faltu gyaan mat do; short bullets aur clear steps do.'
  ].join('\n');

  try {
    const cfgRes = await fetch(
      `${sbUrl}/rest/v1/app_config?key=in.(ai_model,ai_prompt)&select=key,value`,
      { headers: sbHeaders }
    );
    const cfg = cfgRes.ok ? await cfgRes.json() : [];
    cfg.forEach(row => {
      if (row.key === 'ai_model' && row.value) model = String(row.value).trim();
      if (row.key === 'ai_prompt' && row.value) basePrompt = String(row.value).trim();
    });
  } catch (e) {}

  const actionProtocol = [
    'ACTION BUTTON RULES:',
    'Jab user kisi specific task, receipt/file, kharch/payment, ya guest ke baare mein pooche ya naya kaam jodne ko kahe, to jawab ke bilkul ant mein har relevant item ke liye ek alag line par yeh tag likho:',
    '[[ACTION:task|TASK_ID|Button Label]]',
    '[[ACTION:file|FILE_ID|Button Label]]',
    '[[ACTION:payment|PAY_ID|Button Label]]',
    '[[ACTION:guest|GUEST_ID|Button Label]]',
    '[[ACTION:add_task|PROJECT_ID|Kaam ka naam]]',
    'Sirf live snapshot mein maujood exact IDs hi use karo.'
  ].join('\n');

  const models = Array.from(new Set([model, 'gemini-3.5-flash', 'gemini-3.8-flash']));
  const contents = history.map(m => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: String(m.text || '').slice(0, 2000) }]
  }));

  const systemText = [
    basePrompt,
    actionProtocol,
    contextText ? `LIVE APP SNAPSHOT:\n${contextText}` : ''
  ].filter(Boolean).join('\n\n');

  let reply = '';
  let usedModel = model;
  for (const mName of models) {
    const gRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents,
          generationConfig: { temperature: 0.55, maxOutputTokens: 800 }
        })
      }
    );
    if (!gRes.ok) continue;
    const gData = await gRes.json();
    const parts = gData?.candidates?.[0]?.content?.parts || [];
    const txt = parts.map(p => p.text || '').join('').trim();
    if (txt) {
      reply = txt;
      usedModel = mName;
      break;
    }
  }

  if (!reply) {
    return res.status(502).json({ error: 'AI abhi jawab nahi de paaya. Credit nahi kata.', credits: currentLeft });
  }

  const rpcRes = await fetch(`${sbUrl}/rest/v1/rpc/consume_ai_credit`, {
    method: 'POST',
    headers: sbHeaders,
    body: JSON.stringify({ p_uid: uid })
  });
  const nextLeft = rpcRes.ok ? await rpcRes.json() : Math.max(0, currentLeft - 1);

  return res.status(200).json({
    reply,
    model: usedModel,
    credits: nextLeft < 0 ? 0 : nextLeft
  });
}
