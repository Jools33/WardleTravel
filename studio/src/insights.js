// Business insight reports (starting with local competitor research).
//
// The reports are written by a monthly Claude scheduled task on the owner's
// Claude Pro plan, not by this Worker, so they add nothing to the Claude API
// bill. The task commits JSON to a private GitHub repo and the studio reads
// the latest file from there with a read-only token.

const REPORTS = {
  competitors: "reports/competitors",
};

export function insightsConfigured(env) {
  return Boolean(env.INSIGHTS_GITHUB_TOKEN && env.INSIGHTS_REPO);
}

async function ghRaw(env, path) {
  const branch = encodeURIComponent(env.INSIGHTS_BRANCH || "main");
  const res = await fetch(`${env.GITHUB_API_BASE || "https://api.github.com"}/repos/${env.INSIGHTS_REPO}/contents/${path}?ref=${branch}`, {
    headers: {
      authorization: `Bearer ${env.INSIGHTS_GITHUB_TOKEN}`,
      accept: "application/vnd.github.raw+json",
      "user-agent": "wardle-offer-studio",
      "x-github-api-version": "2022-11-28",
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Couldn't read the reports (GitHub ${res.status}).`);
  return res.text();
}

// Returns the latest report plus the months of earlier ones, newest first.
export async function loadReport(env, kind, month) {
  const dir = REPORTS[kind];
  if (!dir) return null;
  if (month && !/^\d{4}-\d{2}$/.test(month)) throw new Error("That report month isn't valid.");
  const text = await ghRaw(env, `${dir}/${month || "latest"}.json`);
  if (!text) return { report: null, history: [] };
  let report;
  try {
    report = JSON.parse(text);
  } catch {
    throw new Error("The latest report couldn't be read. The next run should fix it.");
  }
  let history = [];
  const listing = await ghRaw(env, dir).catch(() => null);
  if (listing) {
    try {
      history = JSON.parse(listing)
        .map((f) => f.name.match(/^(\d{4}-\d{2})\.json$/)?.[1])
        .filter(Boolean)
        .sort()
        .reverse();
    } catch {}
  }
  return { report, history };
}
