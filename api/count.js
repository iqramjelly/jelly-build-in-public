// GET /api/count — returns number of subscribers (public, no auth needed)
export default async function handler(req, res) {
  const GIST_ID = process.env.GIST_ID;
  const GH_TOKEN = process.env.GH_TOKEN;

  if (!GIST_ID || !GH_TOKEN) {
    return res.status(200).json({ count: 0 });
  }

  try {
    const gistRes = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
      headers: {
        Authorization: `Bearer ${GH_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!gistRes.ok) return res.status(200).json({ count: 0 });
    const gist = await gistRes.json();
    const raw = gist.files['subscribers.json']?.content || '{"subscribers":[]}';
    const data = JSON.parse(raw);
    return res.status(200).json({ count: Array.isArray(data.subscribers) ? data.subscribers.length : 0 });
  } catch {
    return res.status(200).json({ count: 0 });
  }
}
