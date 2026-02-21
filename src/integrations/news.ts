import { sanitize } from "../sanitizer/sanitizer.js";

// -- Public interfaces --

export type NewsCategory = "finance" | "tech" | "argentina";

export interface NewsItem {
  title: string;
  link: string;
  pubDate: string;
  source: string;
  category: NewsCategory;
}

export interface NewsDashboardData {
  items: NewsItem[];
  fetchedAt: string;
}

// -- Constants --

const RSS_FEEDS: { url: string; source: string; category: NewsCategory }[] = [
  { url: "https://www.ambito.com/rss/economia.xml", source: "Ámbito Financiero", category: "finance" },
  { url: "https://www.ambito.com/rss/finanzas.xml", source: "Ámbito Finanzas", category: "finance" },
  { url: "https://www.infobae.com/feeds/rss/", source: "Infobae", category: "argentina" },
  { url: "https://feeds.feedburner.com/TheHackersNews", source: "The Hacker News", category: "tech" },
  { url: "https://tn.com.ar/feeds/tecnologia.xml", source: "TN Tecnología", category: "tech" },
  { url: "https://www.lanacion.com.ar/arcio/rss/", source: "La Nación", category: "argentina" },
];

const MAX_ITEMS_PER_FEED = 5;
const MAX_TOTAL_ITEMS = 8;
const MAX_TITLE_LENGTH = 300;
const FETCH_TIMEOUT_MS = 8000;

// -- Helpers --

function sanitizeString(value: string): string {
  const truncated = value.length > MAX_TITLE_LENGTH
    ? value.slice(0, MAX_TITLE_LENGTH) + "..."
    : value;
  return sanitize(truncated).sanitized;
}

function extractTag(xml: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>|<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`);
  const match = xml.match(regex);
  if (!match) return "";
  return (match[1] ?? match[2] ?? "").trim();
}

function parseRSSItems(xml: string, source: string, category: NewsCategory, maxItems: number): NewsItem[] {
  const items: NewsItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null && items.length < maxItems) {
    const itemXml = match[1];
    const title = extractTag(itemXml, "title");
    const link = extractTag(itemXml, "link");
    const pubDate = extractTag(itemXml, "pubDate");

    if (title) {
      items.push({
        title: sanitizeString(title),
        link: link || "",
        pubDate: pubDate || "",
        source,
        category,
      });
    }
  }

  return items;
}

// -- Fetcher --

/**
 * Fetch news from RSS feeds (no API key needed)
 * @param category - Optional category filter
 */
export async function fetchNews(category?: NewsCategory): Promise<NewsDashboardData> {
  const feeds = category
    ? RSS_FEEDS.filter((f) => f.category === category)
    : RSS_FEEDS;

  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

      try {
        const response = await fetch(feed.url, { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`RSS error: ${response.status} ${response.statusText}`);
        }
        const xml = await response.text();
        return parseRSSItems(xml, feed.source, feed.category, MAX_ITEMS_PER_FEED);
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  const allItems: NewsItem[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      allItems.push(...result.value);
    }
  }

  // Sort by pubDate descending, take top N
  allItems.sort((a, b) => {
    const dateA = a.pubDate ? new Date(a.pubDate).getTime() : 0;
    const dateB = b.pubDate ? new Date(b.pubDate).getTime() : 0;
    return dateB - dateA;
  });

  return {
    items: allItems.slice(0, MAX_TOTAL_ITEMS),
    fetchedAt: new Date().toISOString(),
  };
}

/** Available categories for the frontend */
export const NEWS_CATEGORIES: { value: NewsCategory; label: string }[] = [
  { value: "finance", label: "Finanzas" },
  { value: "argentina", label: "Argentina" },
  { value: "tech", label: "Tech" },
];
