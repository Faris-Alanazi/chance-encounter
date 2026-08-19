import { STEAM_TAGS } from "../../steam-tags";

const allowedTagIds = new Set<number>(STEAM_TAGS.map((tag) => tag.id));

type SteamSearchResponse = {
  success: number;
  results_html: string;
  total_count: number;
};

type AppDetails = {
  name?: string;
  header_image?: string;
  capsule_image?: string;
  short_description?: string;
  is_free?: boolean;
  price_overview?: {
    final_formatted?: string;
    discount_percent?: number;
  };
  release_date?: { date?: string };
  genres?: Array<{ description?: string }>;
  platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
};

type ReviewSummary = {
  total_positive?: number;
  total_reviews?: number;
  review_score_desc?: string;
};

function randomInteger(maxExclusive: number) {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x1_0000_0000) {
    throw new Error("The random range must be a positive integer.");
  }

  const range = 0x1_0000_0000;
  const limit = range - (range % maxExclusive);
  const buffer = new Uint32Array(1);
  let value = 0;

  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);

  return value % maxExclusive;
}

function searchUrl(tags: number[], start: number) {
  const params = new URLSearchParams({
    query: "",
    start: String(start),
    count: "1",
    dynamic_data: "",
    sort_by: "Name_ASC",
    category1: "998",
    tags: tags.join(","),
    infinite: "1",
    l: "english",
    cc: "sa",
  });

  return `https://store.steampowered.com/search/results/?${params.toString()}`;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
    headers: {
      Accept: "application/json",
      "Accept-Language": "en-US,en;q=0.9",
      "User-Agent": "ChanceEncounter/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`Steam responded with ${response.status}.`);
  }

  return response.json() as Promise<T>;
}

function appIdsFromHtml(html: string) {
  return Array.from(html.matchAll(/data-ds-appid="(\d+)"/g), (match) => Number(match[1]));
}

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, value: string) => String.fromCodePoint(Number.parseInt(value, 16)))
    .replace(/&#(\d+);/g, (_, value: string) => String.fromCodePoint(Number(value)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function previewFromHtml(html: string) {
  const rows = html.match(/<a href="[\s\S]*?<\/a>/g) ?? [];

  return rows.flatMap((row) => {
    const appId = Number(row.match(/data-ds-appid="(\d+)"/)?.[1]);
    const name = decodeHtml(row.match(/<span class="title">([\s\S]*?)<\/span>/)?.[1]?.trim() ?? "");
    const image = row.match(/<img src="([^"]+)"/)?.[1] ?? null;

    if (!appId || !name) return [];

    return [{
      appId,
      name,
      image,
      url: `https://store.steampowered.com/app/${appId}/`,
    }];
  }).slice(0, 25);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { tags?: unknown; mode?: unknown };
    const tags = Array.isArray(body.tags)
      ? body.tags.filter((tag): tag is number => Number.isInteger(tag) && allowedTagIds.has(tag))
      : [];

    if (body.mode !== "fetch" && body.mode !== "select") {
      return Response.json({ error: "Choose either fetch or select mode." }, { status: 400 });
    }

    if (tags.length < 1 || tags.length > 3 || new Set(tags).size !== tags.length) {
      return Response.json({ error: "Choose between one and three valid Steam tags." }, { status: 400 });
    }

    const firstPage = await fetchJson<SteamSearchResponse>(searchUrl(tags, 0));
    const total = Math.max(0, Math.floor(Number(firstPage.total_count) || 0));

    if (body.mode === "fetch") {
      return Response.json(
        { total, preview: previewFromHtml(firstPage.results_html) },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    if (total === 0) {
      return Response.json({ total: 0, game: null }, { headers: { "Cache-Control": "no-store" } });
    }

    const rank = randomInteger(total);
    const firstPageIds = appIdsFromHtml(firstPage.results_html);
    let appId = rank < firstPageIds.length ? firstPageIds[rank] : undefined;

    if (!appId) {
      const selectedPage = await fetchJson<SteamSearchResponse>(searchUrl(tags, rank));
      appId = appIdsFromHtml(selectedPage.results_html)[0];
    }

    if (!appId) {
      throw new Error("Steam returned a result without a game identifier.");
    }

    const detailsUrl = `https://store.steampowered.com/api/appdetails?appids=${appId}&l=english&cc=sa`;
    const reviewsUrl = `https://store.steampowered.com/appreviews/${appId}?json=1&language=all&purchase_type=all&num_per_page=0`;

    const [detailsPayload, reviewsPayload] = await Promise.all([
      fetchJson<Record<string, { success?: boolean; data?: AppDetails }>>(detailsUrl),
      fetchJson<{ query_summary?: ReviewSummary }>(reviewsUrl).catch(() => ({ query_summary: undefined })),
    ]);

    const details = detailsPayload[String(appId)]?.data;
    if (!details?.name) {
      throw new Error("Steam did not return details for the selected game.");
    }

    const reviews = reviewsPayload.query_summary;
    const reviewPercent = reviews?.total_reviews
      ? Math.round(((reviews.total_positive ?? 0) / reviews.total_reviews) * 100)
      : null;

    return Response.json(
      {
        total,
        position: rank + 1,
        game: {
          appId,
          name: details.name,
          url: `https://store.steampowered.com/app/${appId}/`,
          image: details.header_image ?? details.capsule_image ?? null,
          description: decodeHtml(details.short_description ?? ""),
          price: details.is_free ? "Free" : details.price_overview?.final_formatted ?? null,
          discountPercent: details.price_overview?.discount_percent ?? 0,
          releaseDate: details.release_date?.date ?? null,
          genres: (details.genres ?? []).flatMap((genre) => genre.description ? [genre.description] : []).slice(0, 3),
          platforms: Object.entries(details.platforms ?? {})
            .filter(([, supported]) => supported)
            .map(([platform]) => platform),
          reviewPercent,
          reviewLabel: reviews?.review_score_desc ?? null,
          reviewCount: reviews?.total_reviews ?? null,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Steam could not be reached.";
    return Response.json({ error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
