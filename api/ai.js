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
    `${sbUrl}/rest/v1/users?id=eq.${encodeURIComponent(uid)}&select=status,can_use_ai,ai_credits,bonus_credits,ai_credits_date`,
    { headers: sbHeaders }
  );
  const uRows = uRowRes.ok ? await uRowRes.json() : [];
  const uRow = uRows[0];
  if (!uRow) return res.status(403).json({ error: 'Access nahi hai' });

  const roleLow = String(uRow.status || '').trim().toLowerCase();
  const allowedAi = roleLow === 'admin' || roleLow === 'member' || Boolean(uRow.can_use_ai);
  if (!allowedAi) {
    return res.status(403).json({ error: 'Aapko AI Saathi chat ki anumati nahi hai.' });
  }

  const isStale = !uRow.ai_credits_date || String(uRow.ai_credits_date).slice(0, 10) < todayIST;
  const baseLeft = isStale ? 10 : Math.max(0, Number(uRow.ai_credits ?? 10));
  const bonusLeft = isStale ? 0 : Math.max(0, Number(uRow.bonus_credits ?? 0));
  const currentLeft = baseLeft + bonusLeft;
  if (currentLeft <= 0) {
    return res.status(429).json({
      error: 'आपका क्रेडिट ख़त्म हो चुका है, कृपया कल दुबारा ट्राई करें।',
      credits: 0
    });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
  const summaryNote = String(body.summary || '').slice(0, 800);
  const contextText = String(body.context || '').slice(0, 8000);
  if (!history.length) return res.status(400).json({ error: 'Sawal likhein' });

  let model = 'gemini-3.5-flash-lite';
  let shaadiContext = '';
  let basePrompt = [
    'Tum AI Saathi ho, Vivah 2027 family wedding planner ke smart assistant aur action agent.',
    'Jawab seedha, garamjoshi se aur practical Hinglish/Hindi mein do (user ki bhasha mirror karo). Rupees ₹ mein rakho. Faltu gyaan mat do.'
  ].join('\n');

  try {
    const cfgRes = await fetch(
      `${sbUrl}/rest/v1/app_config?key=in.(ai_model,ai_prompt,shaadi_context)&select=key,value`,
      { headers: sbHeaders }
    );
    const cfg = cfgRes.ok ? await cfgRes.json() : [];
    cfg.forEach(row => {
      if (row.key === 'ai_model' && row.value) model = String(row.value).trim();
      if (row.key === 'ai_prompt' && row.value) basePrompt = String(row.value).trim();
      if (row.key === 'shaadi_context' && row.value) {
        const raw = String(row.value).trim();
        try {
          const obj = JSON.parse(raw);
          if (obj && typeof obj === 'object') {
            shaadiContext = [
              obj.groom_name ? `Var (Dulha): ${obj.groom_name}${obj.groom_parents ? ' (Parents: ' + obj.groom_parents + ')' : ''}` : '',
              obj.bride_name ? `Vadhu (Dulhan): ${obj.bride_name}${obj.bride_parents ? ' (Parents: ' + obj.bride_parents + ')' : ''}` : '',
              obj.paksh ? `Hamara Paksh: ${obj.paksh}` : '',
              obj.dates_schedule ? `Shaadi Dates & Baarat Schedule: ${obj.dates_schedule}` : '',
              obj.venue_place ? `Ghar / Gaon / Venue: ${obj.venue_place}` : '',
              obj.theme ? `Theme: ${obj.theme}` : '',
              obj.extra_notes ? `Special Rules & Notes: ${obj.extra_notes}` : ''
            ].filter(Boolean).join('\n');
          } else {
            shaadiContext = raw;
          }
        } catch (e) {
          shaadiContext = raw;
        }
      }
    });
  } catch (e) {}

  // Fetch live invite card & analytics summary (only for non-limited users)
  let inviteLiveSummary = '';
  if (roleLow !== 'limited') {
    try {
      const [invCardRes, invViewsRes] = await Promise.all([
        fetch(`${sbUrl}/rest/v1/invite_card?id=eq.main&select=tag_text,title,subtitle,date_text,venue_name,venue_address,schedule_rows`, { headers: sbHeaders }),
        fetch(`${sbUrl}/rest/v1/invite_views?select=visitor_id,region,city,device_type&limit=5000`, { headers: sbHeaders })
      ]);
      const cards = invCardRes.ok ? await invCardRes.json() : [];
      const views = invViewsRes.ok ? await invViewsRes.json() : [];
      const card = cards[0];

      const uniq = new Set();
      let anon = 0;
      const stCnt = {};
      const ctCnt = {};
      views.forEach(v => {
        if (v.visitor_id) uniq.add(v.visitor_id);
        else anon++;
        if (v.region) stCnt[v.region] = (stCnt[v.region] || 0) + 1;
        if (v.city) ctCnt[v.city] = (ctCnt[v.city] || 0) + 1;
      });
      const totalV = views.length;
      const uniqueV = uniq.size + anon;
      const repeatV = Math.max(0, totalV - uniqueV);
      const topStates = Object.entries(stCnt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k}: ${n}`).join(', ');
      const topCities = Object.entries(ctCnt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k}: ${n}`).join(', ');

      inviteLiveSummary = [
        'PUBLIC INVITE CARD & ANALYTICS (/invite):',
        card ? `- Card Title: ${card.title || ''} | Date: ${card.date_text || ''} | Venue: ${card.venue_name || ''} ${card.venue_address || ''}` : '',
        `- Live Views: Total ${totalV} views, Unique ${uniqueV}, Repeat ${repeatV}`,
        topStates ? `- Top States: ${topStates}` : '- Top States: Abhi data nahi',
        topCities ? `- Top Cities: ${topCities}` : ''
      ].filter(Boolean).join('\n');
    } catch (e) {}
  }

  const agentProtocol = [
    'STRICT RESPONSE & FORMATTING RULES:',
    '1. User ko sirf wahi data batayein jo unke LIVE APP SNAPSHOT mein hai (Limited/Viewer ke liye strict access boundary follow karein).',
    '2. CORE SHAADI CONTEXT ko hamesha dhyan mein rakhein (jaise gaon ki shaadi ke paramparik niyam — kabhi bhi "RSVP confirm karne ka link bhejein" jaisi generic urban salah mat dein).',
    '3. Jab user data "table" mein maange ya comparison/list pooche, to hamesha clean aur compact Markdown table mein jawab dein (maximum 3-4 chhote columns, cell ke andar ** star mat lagao, aur lambe paragraph mat likho).',
    '4. UNNECESSARY BUTTONS MAT LAGAO: Jab tak user kisi specific task, receipt/file, ya guest ka naam lekar na pooche, tab tak [[ACTION:file|...]] ya [[ACTION:task|...]] chip bilkul mat lagao.',
    '',
    'TOOL 1 — SPECIFIC ITEM BUTTONS (Sirf jab user us item ko maange):',
    '[[ACTION:task|TASK_ID|Button Label]]',
    '[[ACTION:file|FILE_ID|Button Label]]',
    '[[ACTION:payment|PAY_ID|Button Label]]',
    '[[ACTION:guest|GUEST_ID|Button Label]]',
    '[[ACTION:add_task|PROJECT_ID|Kaam ka naam]]',
    '',
    'TOOL 2 — TAB NAVIGATION BUTTON (Jab poore Hisaab, Kaam, Projects ya Guest list ki baat ho):',
    '[[NAV:hisaab|Poora Hisaab Dekhein]]',
    '[[NAV:kaam|Sabhi Kaam Dekhein]]',
    '[[NAV:projects|Sabhi Projects Dekhein]]',
    '[[NAV:guests|Nimantran List Dekhein]]',
    '',
    'TOOL 3 — IN-CHAT IMAGE / PDF REPORT GENERATOR:',
    'Jab user "image", "card", "square report", ya "PDF" banane ko kahe:',
    '[[REPORT:{"format":"image","shape":"square","title":"Report Title","subtitle":"Date/Filter","metrics":[{"label":"Tay","value":"₹50,000"},{"label":"Diya","value":"₹10,000"},{"label":"Baaki","value":"₹40,000"}],"headers":["Col1","Col2","Amount"],"rows":[["Row1","Info","₹5,000"]],"footer":"Vivah 2027 · AI Saathi"}]]',
    '',
    'TOOL 4 — SMART PROJECT NOTE SUGGESTION:',
    'Agar charcha mein koi bada faisla ya budget final ho, to jawab ke ant mein poochhein aur yeh tag dein:',
    '[[SAVE_NOTE:{"project_id":"PRJ-01","title":"Short Note Title","body":"Concise 2-4 line summary"}]]'
  ].join('\n');

  const models = Array.from(new Set([model, 'gemini-3.5-flash', 'gemini-3.8-flash']));
  const contents = history.map(m => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: String(m.text || '').slice(0, 1600) }]
  }));

  const systemText = [
    basePrompt,
    shaadiContext ? `CORE SHAADI CONTEXT (TRUTH):\n${shaadiContext}` : '',
    agentProtocol,
    inviteLiveSummary,
    summaryNote ? `EARLIER CHAT SUMMARY:\n${summaryNote}` : '',
    contextText ? `LIVE APP SNAPSHOT (USER ACCESS SCOPED):\n${contextText}` : ''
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
          generationConfig: { temperature: 0.4, maxOutputTokens: 950 }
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
