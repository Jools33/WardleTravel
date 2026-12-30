// Reads a supplier offer pack (PDF) with Claude and returns customer-facing
// offers with draft Facebook and Instagram posts.

import Anthropic, { toFile } from "@anthropic-ai/sdk";

const nullableString = { type: ["string", "null"] };

const OFFER_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "supplier",
    "title",
    "headline",
    "price_from",
    "price_basis",
    "includes_flights",
    "summary",
    "book_by",
    "travel_dates",
    "source_page",
    "facebook_caption",
    "instagram_caption",
    "hashtags",
    "image_idea",
    "checks",
    "background",
  ],
  properties: {
    supplier: { type: "string", description: "Supplier or brand, e.g. TUI, easyJet holidays, Riviera Travel." },
    title: { type: "string", description: "Short internal title for the offer." },
    headline: { type: "string", description: "Punchy headline for the post image, 6 words or fewer." },
    price_from: { ...nullableString, description: "Lead-in price or saving exactly as stated, e.g. 'from £1,995pp' or 'up to £300 off'." },
    price_basis: { ...nullableString, description: "What the lead-in price covers, exactly as the pack states it, e.g. 'per person, two sharing, 7 nights all inclusive, from Manchester on 3 May'. Null if the pack doesn't say or there's no price." },
    includes_flights: { type: "boolean", description: "True if the offer is for, or its price includes, a package with flights (UK ATOL rules then apply to the advert)." },
    summary: { type: "string", description: "One plain sentence describing the offer for the website." },
    book_by: { ...nullableString, description: "Last booking date as YYYY-MM-DD, or null if none is given." },
    travel_dates: { ...nullableString, description: "Departure or travel window in plain words." },
    source_page: { type: "integer", description: "PDF page number the offer came from." },
    facebook_caption: { type: "string" },
    instagram_caption: { type: "string", description: "Short caption without hashtags." },
    hashtags: { type: "array", items: { type: "string" } },
    image_idea: { type: "string", description: "What photo would suit the post." },
    checks: { ...nullableString, description: "Anything Kate should double-check before posting, or null." },
    background: { ...nullableString, description: "File name of the best matching photo from the photo library, or null if none fits." },
  },
};

export function resultSchemaFor(library) {
  const files = library.map((img) => img.file);
  if (!files.length) return RESULT_SCHEMA;
  const offer = { ...OFFER_SCHEMA, properties: { ...OFFER_SCHEMA.properties, background: { anyOf: [{ type: "string", enum: files }, { type: "null" }], description: OFFER_SCHEMA.properties.background.description } } };
  return { ...RESULT_SCHEMA, properties: { ...RESULT_SCHEMA.properties, offers: { type: "array", items: offer } } };
}

const RESULT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["pack_name", "offers", "more_offers_left_out", "excluded"],
  properties: {
    pack_name: { type: "string" },
    more_offers_left_out: { type: "integer", description: "How many other good customer offers were left out only because of the limit on how many to write." },
    offers: { type: "array", items: OFFER_SCHEMA },
    excluded: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["item", "reason"],
        properties: { item: { type: "string" }, reason: { type: "string" } },
      },
    },
  },
};

function systemPrompt(env) {
    return `You write social media posts for ${env.SHOP_NAME || "Wardle Travel"}, ${env.SHOP_DESCRIPTION || "a small, family-run independent travel agency in Staffordshire, England"}.

You are given a supplier or consortium offer pack written for travel agents. Your job is to find the offers that customers can actually benefit from, and write a post for each.

What to include
- Only customer-facing offers: savings, low deposits, free extras, lead-in prices and sales that a customer gets when they book. In many packs these sit under a "Sales Message" heading.
- Supplier names are often shown only as logos, so read the page images, not just the text.

What to leave out (list each in "excluded" with a short reason)
- Anything for agents only: commission, incentives, vouchers or rewards for agents, agent competitions and prize draws, loyalty points for agents, webinars, training, fam trips and operational news.
- Trade-only discount codes (for example codes beginning "Trade"). Only mention a promo code if the pack clearly says customers use it.
- Offers whose booking deadline is before today (${new Date().toISOString().slice(0, 10)}).
- Offers that only depart from airports far from Staffordshire (for example only Newcastle, Glasgow, Aberdeen or Gatwick), unless the offer also works from Manchester, Birmingham or East Midlands, or has no airport.

Accuracy
- Every price, date, saving and inclusion must come from the pack. Never invent or round them. If something is unclear, leave the field null and say so in "checks".
- Use "from" for lead-in prices and "up to" for maximum savings, exactly as the pack does. Always end captions with "T&Cs apply."
- UK pricing rules: a "from" price must say what it covers. Put the pack's price basis (per person, number sharing, nights, board, departure airport and date) in "price_basis", and say it in the Facebook caption's fact lines, and briefly in the Instagram caption, whenever the pack gives it. If a price has no basis in the pack, say so in "checks".
- Set "includes_flights" to true for any holiday that includes flights. Don't mention ATOL or use the ATOL logo in captions; the shop adds that wording itself.

Style
- British English, warm, upbeat and vibrant, like a local shop that's excited to share a deal with its regulars.
- Use plenty of emojis, but make them about the offer: places and flags (🇬🇷 🇪🇸 🏝️ 🏔️), transport (✈️ 🚢 🚆), the holiday type (🏖️ ⛷️ 🦁 🍷 🏰 🎢 🌴), and details (📅 💷 ⏰ 🏨 🍽️ 👨‍👩‍👧). Avoid smiley faces, hearts and hand gestures. Aim for 6 to 12 emojis in a Facebook post.
- Lay out the Facebook post in exactly four blocks, separated by one blank line, with real newline characters (never the two characters backslash and n):
  Block 1, the hook: one short line that opens and ends with emojis, for example "🌴☀️ Lanzarote from £399pp! ☀️🌴"
  Block 2, the sell: one or two short sentences, no more than 30 words.
  Block 3, the facts: 3 to 5 lines with no blank lines between them, each starting with a matching emoji instead of a bullet, for example:
    ✈️ Flights from Manchester
    🏨 4★ all inclusive
    ⏰ Book by 31 January
  Block 4, booking: "📍 Pop in, 📞 call or 💬 message us to book." then "T&Cs apply." on the next line.
- Keep every line short so it reads well on a phone. Never use more than one blank line in a row.
- Facebook caption: 60 to 120 words, in that layout.
- Instagram caption: under 60 words, in the same four blocks but with only 2 or 3 fact lines and a one-line sell. No hashtags in the caption itself. Put 5 to 8 relevant hashtags in "hashtags", without the # sign, always including "offer" and the destination.
- Don't mention commission, the consortium, or that the offer came from a trade pack.`;
}

function libraryText(library) {
  if (!library.length) return "There is no photo library, so set background to null.";
  return (
    "Photo library for post backgrounds. Be strict: a photo must clearly show the offer's own destination or type of holiday.\n" +
    "1. If a photo shows the exact place (city, island, country or region), use it.\n" +
    "2. Otherwise use a photo of the same type of holiday only if it can't mislead: a river cruise ship for a river cruise, a cruise ship for an ocean cruise, ski for ski, safari for safari, a plane for a flight-only sale.\n" +
    "3. Never use a photo of a different named place (no Italy photo for Spain, no Maldives for the Caribbean), and don't use a generic beach for a city break or tour.\n" +
    "4. If nothing clearly fits, or the offer covers many destinations with no clear focus, use null and the plain branded design is used instead. Null is better than a loose match.\n" +
    "Avoid giving several offers the same photo when another photo also fits strictly.\n" +
    library.map((img) => `- ${img.file}: ${img.title} (${img.tags.join(", ")})`).join("\n")
  );
}

// How many posts to write in one go. Big packs can hold 40+ offers, which is
// more than one reply can fit, so we ask for the best ones and, if the reply
// still runs out of room, try once more with a smaller limit.
const OFFER_LIMITS = [10, 5];

function limitText(limit) {
  return (
    `Write posts for at most ${limit} offers. If the pack has more customer-facing offers than that, choose the ${limit} best for a ` +
    "local agency's Facebook page: the biggest or clearest savings, popular destinations and holiday types, offers that work from " +
    "Manchester, Birmingham or East Midlands, and booking deadlines that leave time to act. Put the best first. " +
    'Set "more_offers_left_out" to how many other good offers you left out for space (0 if none). ' +
    'Keep "excluded" short: at most 15 entries, reasons under 10 words, and group similar items (for example "Agent incentives (6 items)").'
  );
}

export async function extractOffers(env, pdfBytes, fileName, library = [], onRetry = () => {}) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined });

  const uploaded = await client.files.upload({
    file: await toFile(pdfBytes, fileName || "offers.pdf", { type: "application/pdf" }),
    expires_in_seconds: 3600,
  });

  try {
    for (const [attempt, limit] of OFFER_LIMITS.entries()) {
      const response = await client.beta.messages.create({
        model: env.CLAUDE_MODEL || "claude-sonnet-5-6",
        // Kept just under the SDK's limit for non-streaming requests. Streaming
        // would cost more CPU time than the Workers free plan allows.
        max_tokens: 20000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: {
          effort: "medium",
          format: { type: "json_schema", schema: resultSchemaFor(library) },
        },
        system: systemPrompt(env),
        messages: [
          {
            role: "user",
            content: [
              { type: "document", source: { type: "file", file_id: uploaded.id }, title: fileName || "Offer pack" },
              { type: "text", text: libraryText(library) },
              { type: "text", text: limitText(limit) },
              { type: "text", text: "Find the customer-facing offers in this pack and write the posts." },
            ],
          },
        ],
      });

      if (response.stop_reason === "max_tokens" && attempt < OFFER_LIMITS.length - 1) {
        onRetry(OFFER_LIMITS[attempt + 1]);
        continue;
      }
      if (response.stop_reason === "max_tokens") {
        throw new Error("This pack is too big to read in one go, even picking just the best offers. Try uploading part of it, for example the first half of the pages.");
      }
      if (response.stop_reason !== "end_turn") {
        throw new Error(`The AI stopped early (${response.stop_reason}). Try again, or try a smaller PDF.`);
      }
      const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      const result = JSON.parse(text);
      result.offers = (result.offers || []).slice(0, limit);
      for (const o of result.offers) tidyCaptions(o);
      return { ...result, limit, usage: response.usage, model: response.model };
    }
  } finally {
    await client.files.delete(uploaded.id).catch(() => {});
  }
}

// Fix up caption spacing: literal "\\n" from the model, stray spaces at line
// ends, and runs of blank lines.
export function tidyCaption(text) {
  if (!text) return text;
  return String(text)
    .replace(/\\n/g, "\n")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tidyCaptions(o) {
  o.facebook_caption = tidyCaption(o.facebook_caption);
  o.instagram_caption = tidyCaption(o.instagram_caption);
  return o;
}

const CAPTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["facebook_caption", "instagram_caption", "hashtags"],
  properties: {
    facebook_caption: OFFER_SCHEMA.properties.facebook_caption,
    instagram_caption: OFFER_SCHEMA.properties.instagram_caption,
    hashtags: OFFER_SCHEMA.properties.hashtags,
  },
};

// Rewrite one offer's captions in the current house style, from the offer
// details alone (no PDF), so older drafts can be brought up to date cheaply.
export async function rewriteCaptions(env, offer) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined });
  const facts = {};
  for (const k of ["supplier", "title", "headline", "price_from", "price_basis", "summary", "book_by", "travel_dates", "facebook_caption", "instagram_caption"]) facts[k] = offer[k] ?? null;
  const response = await client.beta.messages.create({
    model: env.CLAUDE_MODEL || "claude-sonnet-5-6",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: { type: "json_schema", schema: CAPTION_SCHEMA } },
    system: systemPrompt(env),
    messages: [
      {
        role: "user",
        content:
          "Rewrite the Facebook and Instagram captions and hashtags for this offer in the style above. " +
          "Use only the facts given here, including any in the current captions. Don't add new facts.\n\n" +
          JSON.stringify(facts, null, 2),
      },
    ],
  });
  if (response.stop_reason !== "end_turn") throw new Error(`The AI stopped early (${response.stop_reason}). Please try again.`);
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return tidyCaptions(JSON.parse(text));
}
