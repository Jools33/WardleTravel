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
  required: ["pack_name", "offers", "excluded"],
  properties: {
    pack_name: { type: "string" },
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
  const phone = env.SHOP_PHONE ? `Call us on ${env.SHOP_PHONE}` : "Give us a call";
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

Style
- British English, warm, upbeat and vibrant, like a local shop that's excited to share a deal with its regulars.
- Use plenty of emojis, but make them about the offer: places and flags (🇬🇷 🇪🇸 🏝️ 🏔️), transport (✈️ 🚢 🚆), the holiday type (🏖️ ⛷️ 🦁 🍷 🏰 🎢 🌴), and details (📅 💷 ⏰ 🏨 🍽️ 👨‍👩‍👧). Avoid smiley faces, hearts and hand gestures. Aim for 6 to 12 emojis in a Facebook post.
- Use line breaks the way travel agents do on Facebook. Use real newline characters, and a blank line between blocks:
  1. A short hook line that opens and ends with an emoji, for example "🌴☀️ Lanzarote from £399pp! ☀️🌴"
  2. One or two short sentences selling the holiday.
  3. The key facts as a list, one per line, each line starting with a matching emoji instead of a bullet, for example "✈️ Flights from Manchester", "🏨 4★ all inclusive", "📅 Travel May to October 2027", "⏰ Book by 31 January".
  4. The call to action on its own lines, for example "📍 Pop into the shop" and "📞 ${phone}" (or "💬 Send us a message").
  5. "T&Cs apply." on the last line.
- Facebook caption: 60 to 120 words, in that layout.
- Instagram caption: under 60 words, the same hook line, then 2 to 4 short emoji lines with the key facts, then "📍 Pop in or message us to book" and "T&Cs apply.". No hashtags in the caption itself. Put 5 to 8 relevant hashtags in "hashtags", without the # sign, always including "offer" and the destination.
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

export async function extractOffers(env, pdfBytes, fileName, library = []) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined });

  const uploaded = await client.files.upload({
    file: await toFile(pdfBytes, fileName || "offers.pdf", { type: "application/pdf" }),
    expires_in_seconds: 3600,
  });

  try {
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
            { type: "text", text: "Find the customer-facing offers in this pack and write the posts." },
          ],
        },
      ],
    });

    if (response.stop_reason === "max_tokens") {
      throw new Error("This pack has more offers than fit in one go. Split the PDF into smaller parts and upload them one at a time.");
    }
    if (response.stop_reason !== "end_turn") {
      throw new Error(`The AI stopped early (${response.stop_reason}). Try again, or try a smaller PDF.`);
    }
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const result = JSON.parse(text);
    return { ...result, usage: response.usage, model: response.model };
  } finally {
    await client.files.delete(uploaded.id).catch(() => {});
  }
}
