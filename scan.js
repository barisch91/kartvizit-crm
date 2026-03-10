import https from 'https';

export const config = { api: { bodyParser: { sizeLimit: '20mb' } } };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const apiKey = req.headers['x-api-key'];
  if (!apiKey || !apiKey.startsWith('sk-'))
    return res.status(400).json({ error: 'Geçersiz API anahtarı' });

  const { image, mime } = req.body;
  if (!image) return res.status(400).json({ error: 'Görsel bulunamadı' });

  const finalMime = (!mime || mime === 'image/jpg') ? 'image/jpeg' : mime;

  const payload = JSON.stringify({
    model: 'claude-opus-4-5',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: finalMime, data: image } },
        { type: 'text', text: `You are a multilingual OCR for business cards. Support Latin, Arabic (RTL), Cyrillic, Greek, CJK.

Return ONLY these labeled lines, nothing else:

Ad: [first name]
Soyad: [last name]
Şirket: [company]
Ünvan: [job title]
Telefon: [all phones comma-separated]
E-posta: [email]
Adres: [full address, country in English at end]
Web: [website]
Notlar: [fax, social media, original non-Latin name, other info]` }
      ]
    }]
  });

  try {
    const result = await new Promise((resolve, reject) => {
      const options = {
        hostname: 'api.anthropic.com',
        path: '/v1/messages',
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(payload),
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        }
      };
      const r = https.request(options, resp => {
        let data = '';
        resp.on('data', c => data += c);
        resp.on('end', () => {
          try { resolve(JSON.parse(data)); }
          catch { reject(new Error('JSON parse hatası: ' + data.slice(0, 100))); }
        });
      });
      r.on('error', reject);
      r.write(payload);
      r.end();
    });

    if (result.error) return res.status(400).json({ error: result.error.message });
    if (!Array.isArray(result.content)) return res.status(500).json({ error: 'Beklenmeyen yanıt' });

    const text = result.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    res.json({ text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
