/**
 * Vercel Node serverless adapter for the existing GodsEye /api dispatcher.
 * Local `npm run dev` still uses the Vite plugin; production on Vercel hits here.
 */
import { dispatchApiRequest } from '../server/dispatcher.mjs';

export default async function handler(req, res) {
  if (req.url && !String(req.url).startsWith('/api/')) {
    const suffix = String(req.url).startsWith('/') ? req.url : `/${req.url}`;
    req.url = `/api${suffix}`;
  }
  const handled = await dispatchApiRequest(req, res);
  if (!handled && !res.headersSent) {
    res.writeHead(404, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify({ error: 'Not Found' }));
  }
}
