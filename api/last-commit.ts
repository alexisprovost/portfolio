import type { VercelRequest, VercelResponse } from "@vercel/node";

const GH_USER = "alexisprovost";

const FRESH_TTL_MS = 5 * 60 * 1000;
const STALE_TTL_MS = 24 * 60 * 60 * 1000;

interface PushEvent {
  type: string;
  created_at: string;
  repo: { name: string };
  payload: {
    commits?: { sha: string; message: string }[];
  };
}

interface CommitPayload {
  ok: true;
  message: string;
  repo: string;
  sha: string;
  url: string;
  at: string;
}

let cached: { payload: CommitPayload; fetchedAt: number } | null = null;
let inflight: Promise<CommitPayload | null> | null = null;

const fetchLatest = async (): Promise<CommitPayload | null> => {
  const r = await fetch(
    `https://api.github.com/users/${GH_USER}/events/public?per_page=30`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "alexisprovost.com",
        ...(process.env.GITHUB_TOKEN
          ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
          : {}),
      },
      signal: AbortSignal.timeout(4000),
    }
  );
  if (!r.ok) return null;
  const events = (await r.json()) as PushEvent[];
  const push = events.find(
    (e) => e.type === "PushEvent" && e.payload.commits && e.payload.commits.length > 0
  );
  if (!push) return null;
  const commits = push.payload.commits!;
  const last = commits[commits.length - 1];
  return {
    ok: true,
    message: last.message.split("\n")[0].slice(0, 160),
    repo: push.repo.name,
    sha: last.sha,
    url: `https://github.com/${push.repo.name}/commit/${last.sha}`,
    at: push.created_at,
  };
};

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=300, stale-while-revalidate=86400"
  );

  const now = Date.now();

  if (cached && now - cached.fetchedAt < FRESH_TTL_MS) {
    return res.status(200).json(cached.payload);
  }

  if (!inflight) {
    inflight = fetchLatest()
      .then((payload) => {
        if (payload) cached = { payload, fetchedAt: Date.now() };
        return payload;
      })
      .catch(() => null)
      .finally(() => {
        inflight = null;
      });
  }

  const fresh = await inflight;
  if (fresh) return res.status(200).json(fresh);

  if (cached && now - cached.fetchedAt < STALE_TTL_MS) {
    return res.status(200).json(cached.payload);
  }

  return res.status(200).json({ ok: false });
}
