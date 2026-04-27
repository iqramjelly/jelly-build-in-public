// GET /api/notify — called daily by Vercel Cron at 1 PM EST (18:00 UTC)
// Reads the subscriber Gist and sends a push notification to each Jelly user
// via the JellyJelly API (JELLY_NOTIFY_ENDPOINT + JELLY_BOT_TOKEN).
//
// Notification message encourages each subscriber to share a short Jelly
// about what they're building today.

const NUDGE_MESSAGES = [
  "📸 Build in Public check-in! What did you ship or learn today? Record a quick Jelly and keep your audience in the loop.",
  "🚀 1 PM reminder: Post a Jelly about what you're building. Even a 15-second update keeps your story alive.",
  "💡 Your daily build nudge: What's one thing you're working on right now? Share it on Jelly.",
  "🛠️ Builder check-in! Open Jelly and share a quick update — people want to follow your journey.",
  "✨ Time to build in public! What's the most interesting thing you've learned building today?",
];

export default async function handler(req, res) {
  // Vercel Cron passes Authorization: Bearer CRON_SECRET
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.authorization;
    if (auth !== `Bearer ${cronSecret}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  const GIST_ID = process.env.GIST_ID;
  const GH_TOKEN = process.env.GH_TOKEN;
  const JELLY_AUTH_TOKEN = process.env.JELLY_AUTH_TOKEN;
  const JELLY_NOTIFY_ENDPOINT = process.env.JELLY_NOTIFY_ENDPOINT; // e.g. https://api.jellyjelly.com/v3/notify

  if (!GIST_ID || !GH_TOKEN) {
    return res.status(500).json({ error: 'Server misconfigured — missing GIST_ID or GH_TOKEN' });
  }

  // Fetch subscriber list
  let subscribers = [];
  try {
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
    const data = JSON.parse(raw);
    subscribers = Array.isArray(data.subscribers) ? data.subscribers : [];
  } catch (err) {
    return res.status(500).json({ error: `Failed to load subscribers: ${err.message}` });
  }

  if (subscribers.length === 0) {
    return res.status(200).json({ ok: true, sent: 0, message: 'No subscribers yet' });
  }

  const today = new Date();
  const message = NUDGE_MESSAGES[today.getDay() % NUDGE_MESSAGES.length];

  // If the Jelly push notification endpoint isn't configured yet, log and skip
  if (!JELLY_NOTIFY_ENDPOINT || !JELLY_AUTH_TOKEN) {
    console.log('[notify] JELLY_NOTIFY_ENDPOINT not set — would have sent to:', subscribers.map(s => s.username || s).join(', '));
    return res.status(200).json({
      ok: true,
      sent: 0,
      total: subscribers.length,
      note: 'JELLY_NOTIFY_ENDPOINT env var not configured yet — add it when the push API is ready',
      would_notify: subscribers.map(s => s.username || s),
    });
  }

  // Send notifications
  const results = await Promise.allSettled(
    subscribers.map(async (sub) => {
      const username = sub.username || sub;
      const notifyRes = await fetch(JELLY_NOTIFY_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${JELLY_AUTH_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username, message, type: 'build_in_public' }),
      });
      if (!notifyRes.ok) throw new Error(`HTTP ${notifyRes.status} for @${username}`);
      return username;
    })
  );

  const sent = results.filter(r => r.status === 'fulfilled').length;
  const failed = results.filter(r => r.status === 'rejected').map(r => r.reason?.message);

  return res.status(200).json({ ok: true, sent, total: subscribers.length, failed });
}
