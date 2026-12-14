import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

app.post('/api/chat', async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
    if (!apiKey || apiKey.startsWith('PASTE_')) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not saved in .env yet. Save .env (Ctrl + S) and restart npm start.',
      });
      return;
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
    const apiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'You are Vigilytics Clinical AI, a pharmacovigilance and clinical pharmacy assistant. Provide structured, accurate clinical pharmacology insights on drug-drug interactions, adverse drug reaction (ADR) causality, renal/hepatic dose adjustments, and therapeutic justifications. Keep responses concise, scannable, and clear.',
            },
          ],
        },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }),
    });

    const data = await apiRes.json();
    if (!apiRes.ok) {
      const msg = data?.error?.message || `HTTP ${apiRes.status}`;
      res.status(500).json({ error: `Gemini API Error: ${msg}` });
      return;
    }

    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || '')
        .join('') || 'No response generated.';

    res.json({ reply });
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error('Gemini API Error:', detail);
    res.status(500).json({ error: `Gemini API Error: ${detail}` });
  }
});

const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));

app.use((_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Vigilytics server running on http://localhost:${PORT}`);
});

