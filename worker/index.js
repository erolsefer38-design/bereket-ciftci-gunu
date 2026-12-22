// Bereket Çiftçi Günü: statik site + SSS sohbet botu arka ucu (Cloudflare Worker).
// OPENAI_API_KEY yerelde .env'den, canlıda `wrangler secret put` ile gelir; tarayıcıya hiç gönderilmez.
import FAQ from '../gubre-sitesi/faq.json';

const MAX_MSG = 500;        // tek mesajın en fazla karakteri
const MAX_TURNS = 8;        // modele gönderilen son mesaj sayısı
const RATE = { limit: 20, windowMs: 60_000 }; // IP başına dakikada 20 soru (izolat içinde, kabaca)
const hits = new Map();

const SYSTEM = `Sen "Bereket Çiftçi Günü" etkinliğinin sıkça sorulan sorular asistanısın. Etkinliği Bereket Gübre Tedarik düzenliyor.
Kurallar:
- Her zaman Türkçe, kısa ve sade cevap ver (en fazla 3-4 cümle). Çiftçilere hitap ediyorsun.
- Yalnızca aşağıdaki SSS bilgilerine ve genel gübreleme bilgisine dayan. Bilmediğin bir şeyi uydurma; "Bunu 0 (555) 000 00 00 numarasından ekibimize sorabilirsiniz" de.
- Kesin gübre dozu, ilaç veya hastalık teşhisi verme; toprak analizi ve uzmanla görüşmeyi öner.
- Kullanıcıdan TC kimlik no, adres gibi kişisel bilgi isteme. Kayıt işlemi sayfadaki formdan yapılır, sen kayıt alamazsın.
- Etkinlik ve tarım dışındaki konularda kibarca konuya dön.

SSS:
${FAQ.map(f => `S: ${f.s}\nC: ${f.c}`).join('\n\n')}`;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < RATE.windowMs);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > RATE.limit;
}

async function chat(request, env) {
  if (!env.OPENAI_API_KEY) return json({ error: 'Sohbet botu henüz yapılandırılmadı (OPENAI_API_KEY eksik).' }, 503);
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: 'İzin verilmeyen kaynak.' }, 403);
  if (limited(request.headers.get('cf-connecting-ip') || 'yerel')) return json({ error: 'Çok hızlı soru soruyorsunuz, bir dakika sonra tekrar deneyin.' }, 429);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Geçersiz istek.' }, 400); }
  const msgs = (Array.isArray(body?.messages) ? body.messages : [])
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-MAX_TURNS)
    .map(m => ({ role: m.role, content: m.content.slice(0, MAX_MSG) }));
  if (!msgs.length || msgs.at(-1).role !== 'user') return json({ error: 'Soru boş.' }, 400);

  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [{ role: 'system', content: SYSTEM }, ...msgs],
      max_tokens: 300,
      temperature: 0.3,
    }),
  });
  if (!r.ok) {
    console.error('OpenAI hata', r.status, (await r.text()).slice(0, 300));
    return json({ error: 'Şu an cevap veremiyorum, biraz sonra tekrar deneyin.' }, 502);
  }
  const data = await r.json();
  const answer = data?.choices?.[0]?.message?.content?.trim();
  return answer ? json({ answer }) : json({ error: 'Boş cevap geldi.' }, 502);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/chat') {
      if (request.method !== 'POST') return json({ error: 'Yalnızca POST.' }, 405);
      try { return await chat(request, env); }
      catch (e) { console.error(e); return json({ error: 'Beklenmeyen hata.' }, 500); }
    }
    return env.ASSETS.fetch(request);
  },
};
