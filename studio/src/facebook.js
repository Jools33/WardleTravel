// Posts a photo with a caption to the Facebook Page through the Graph API.
// FB_PAGE_TOKEN is a Page access token with pages_manage_posts.

export async function publishPhoto(env, { imageBytes, caption, scheduledAt }) {
  const version = env.FB_GRAPH_VERSION || "v24.0";
  const form = new FormData();
  form.append("source", new Blob([imageBytes], { type: "image/jpeg" }), "offer.jpg");
  form.append("message", caption);
  form.append("access_token", env.FB_PAGE_TOKEN);
  if (scheduledAt) {
    // Facebook accepts schedules between 10 minutes and 30 days ahead.
    form.append("published", "false");
    form.append("scheduled_publish_time", String(scheduledAt));
  }
  const res = await fetch(`${env.FB_GRAPH_BASE || "https://graph.facebook.com"}/${version}/${env.FB_PAGE_ID}/photos`, {
    method: "POST",
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const msg = data.error?.message || `Facebook said no (HTTP ${res.status}).`;
    throw new Error(`Facebook: ${msg}`);
  }
  return data; // { id, post_id }
}
