# Wardle Offer Studio

A small web app for turning supplier offer PDFs into social media posts.

1. Upload an offer pack (for example the Hays Peaks Pack).
2. Claude (Sonnet 5.6 by default) reads it, keeps only the offers customers can use (agent incentives, commission, trade codes and expired offers are left out) and writes a Facebook post, an Instagram caption and hashtags for each one.
3. Each offer gets a branded square image in the Wardle colours. You can swap in your own photo.
4. Edit anything, then **Post to Facebook** (now or scheduled), or copy the text and save the image to post by hand.
5. Posted offers appear in the "Latest offers" section of the website, and drop off when their booking date passes.
6. The **Competitors** tab shows a monthly report on travel agents within 15 miles of Cheadle: a map with a catchment circle round each one (darker where they overlap), which towns are saturated or under-served, and each agent's network, estimated size, social media, reviews and offers.

It runs as a Cloudflare Worker (free plan). The code is in this folder and deploys from GitHub Actions when it changes on `main`.

## Costs

- Cloudflare Workers and KV: free plan.
- Claude API: pay as you go. With the default model, Claude Sonnet 5.6, reading a pack costs roughly 15p for a 25-page PDF and about 50p for an 85-page one. If Sonnet misses offers or gets details wrong, set `CLAUDE_MODEL` to `claude-opus-5-6` in `wrangler.toml`. It's more thorough but costs about twice as much.
- Facebook Graph API and GitHub: free.
- Competitor reports: no API cost. A Claude scheduled task on the owner's Claude Pro plan ("Monthly local competitor check", 1st of each month at 7:23am, managed at [claude.ai/code/routines](https://claude.ai/code/routines)) does the research and uses ordinary Pro usage. It saves JSON to the private WardleTravelCompetitorAnalysis repo, branch `main`, in `reports/competitors/` (`latest.json` plus one file per month). The studio only reads it. The map uses OpenStreetMap tiles, with Leaflet served from `public/vendor/leaflet` (BSD licence).

## One-off setup

Add each value below as a repository secret in GitHub (**Settings → Secrets and variables → Actions → New repository secret**) on the WardleTravel repo. Then run the **Deploy Offer Studio** workflow (Actions tab), or merge a change to `main`.

| Secret | Where it comes from |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Free Cloudflare account. **My Profile → API Tokens → Create Token → Custom token**, with these account permissions: **Workers Scripts: Edit** and **Workers KV Storage: Edit**. |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard, **Workers & Pages** overview, right-hand side. |
| `ANTHROPIC_API_KEY` | [Claude Console](https://platform.claude.com): add some credit under Billing, then **API keys → Create key**. |
| `STUDIO_PASSWORD` | Any password. Kate uses this to log in. |
| `STUDIO_SESSION_SECRET` | Any long random string (40+ characters). It signs the login cookie. |
| `SITE_GITHUB_TOKEN` | GitHub **Settings → Developer settings → Fine-grained tokens**. Give it access to WardleTravel only, with **Contents: Read and write**. |
| `INSIGHTS_GITHUB_TOKEN` | For the Competitors tab. A second fine-grained token with access to **WardleTravelCompetitorAnalysis** only, **Contents: Read-only**. |
| `SHOP_PHONE` | Optional. The shop number to use in captions. Kept as a secret so it isn't in the public code. |
| `FB_PAGE_ID`, `FB_PAGE_TOKEN` | Optional at first, see below. Without them the studio works in copy-and-paste mode. |

When the workflow finishes, the studio is at `https://wardle-offer-studio.<your-subdomain>.workers.dev` (shown in the workflow log).

### Connecting Facebook

1. Go to [developers.facebook.com](https://developers.facebook.com), log in with an account that is an admin of the Wardle Travel Page, and create an app (type **Business**).
2. Open **Tools → Graph API Explorer**, pick the app, and add the permissions `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`. Generate a token and approve the Wardle Travel Page.
3. Swap it for a long-lived token: open **Tools → Access Token Debugger**, paste the token and press **Extend Access Token**.
4. Back in the Graph API Explorer, with the long-lived token, request `me/accounts`. The Wardle Travel entry has an `id` (the Page ID) and an `access_token` (a Page token that doesn't expire). Save them as `FB_PAGE_ID` and `FB_PAGE_TOKEN`.

The app can stay in development mode, because it only posts to a Page its own admins manage.

## Working on it locally

```bash
cd studio
npm install
node test/mock-server.mjs &   # stand-ins for Claude, Facebook and GitHub
cp .dev.vars.example .dev.vars
npx wrangler dev
npm test
```

## Notes

- Offers and drafts are stored in Cloudflare KV. Uploaded PDFs are sent to the Claude Files API with a one-hour expiry and deleted after reading. They are never stored in this repo.
- Pack reading uses one non-streaming request (up to 20,000 output tokens) to stay inside the Workers free plan's CPU limit. A very large pack may need splitting.
- Refusal fallbacks are turned on (`fallbacks: "default"`), so if Claude declines a request it's retried on a fallback model.
- Instagram posting needs a public image URL. That's a later step: posted images are already committed to the websites, so they can be reused for it.
