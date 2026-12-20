import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const buildPrompt = () => `You are a highly accurate audio transcription service.
Transcribe the provided audio file and generate lyrics in LRC format.
LRC format includes timestamps for each line, like [mm:ss.xx].
If the audio has no lyrics, just return "[00:00.00]Instrumental".
If transcription is not possible, return "[00:00.00]Transcription failed."`;

const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));

app.post('/api/transcribe-audio', async (req, res) => {
  const { data, mimeType } = (req.body ?? {}) as {
    data?: string;
    mimeType?: string;
  };

  if (!ai) {
    res.status(500).json({
      error: 'Missing GEMINI_API_KEY on the server.',
    });
    return;
  }

  if (!data || !mimeType) {
    res.status(400).json({ error: 'Missing audio payload.' });
    return;
  }

  try {
    const result = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              data,
              mimeType,
            },
          },
          { text: buildPrompt() },
        ],
      },
    });

    res.status(200).json({ text: result.text?.trim() ?? '' });
  } catch (error) {
    console.error('Gemini transcription failed', error);
    const message =
      error instanceof Error ? error.message : 'Transcription failed.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.join(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    app.use((_req, res) => {
      res.status(503).send('Build output not found. Run npm run build first.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
