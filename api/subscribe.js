// POST /api/subscribe — adds a Jelly username to the GitHub Gist subscriber list
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { username } = req.body || {};
  if (!username || typeof username !== 'string' || !/^[a-zA-Z0-9_.-]{1,50}$/.test(username)) {
    return res.status(400).json({ error: 'Invalid username' });
  }

  const clean = username.trim().toLowerCase().replace(/^@/, '');
  const GIST_ID = process.env.GIST_ID;
  const GH_TOKEN = process.env.GH_TOKEN;

  if (!GIST_ID || !GH_TOKEN) {
    return res.status(500).json({ error: 'Server misconfigured' });
  }

  try {
    // Fetch current gist
    const gistRes = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
      headers: {
        Authorization: `Bearer ${GH_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!gistRes.ok) throw new Error('Failed to fetch gist');
    const gist = await gistRes.json();

    const raw = gist.files['subscribers.json']?.content || '{"subscribers":[]}';
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      data = { subscribers: [] };
    }
    if (!Array.isArray(data.subscribers)) data.subscribers = [];

    // Check duplicate
    if (data.subscribers.some((s) => (s.username || s) === clean)) {
      return res.status(409).json({ error: 'Already subscribed', username: clean });
    }

    // Append
    data.subscribers.push({ username: clean, subscribed_at: new Date().toISOString() });

    // Update gist
    const updateRes = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${GH_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({
        files: {
          'subscribers.json': { content: JSON.stringify(data, null, 2) },
        },
      }),
    });
    if (!updateRes.ok) throw new Error('Failed to update gist');

    return res.status(200).json({ ok: true, username: clean, count: data.subscribers.length });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to save subscriber' });
  }
}
