import { useEffect } from "react";
import {
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  canonicalUrlFor,
  type SeoConfig,
} from "@/lib/seo";
import { trackPageView } from "@/lib/analytics";

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href?: string) {
  const existing = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!href) {
    existing?.remove();
    return;
  }
  const el = existing || document.createElement("link");
  el.setAttribute("rel", "canonical");
  el.setAttribute("href", href);
  if (!existing) {
    document.head.appendChild(el);
  }
}

export default function SeoHead({
  title,
  description,
  canonicalPath,
  robots = "index, follow",
  ogType = "website",
  ogImage = DEFAULT_OG_IMAGE,
  ogImageAlt,
  schemas = [],
}: SeoConfig) {
  const canonicalUrl = canonicalPath ? canonicalUrlFor(canonicalPath) : undefined;
  const schemaJson = JSON.stringify(schemas);

  useEffect(() => {
    document.documentElement.lang = "en";
    document.title = title;

    upsertMeta("name", "description", description);
    upsertMeta("name", "robots", robots);
    upsertCanonical(canonicalUrl);

    upsertMeta("property", "og:type", ogType);
    upsertMeta("property", "og:locale", "en_IN");
    upsertMeta("property", "og:site_name", SITE_NAME);
    if (canonicalUrl) {
      upsertMeta("property", "og:url", canonicalUrl);
    }
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:image", ogImage);
    upsertMeta("property", "og:image:secure_url", ogImage);
    upsertMeta("property", "og:image:alt", ogImageAlt || title);

    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);
    upsertMeta("name", "twitter:image", ogImage);

    // Replace page-level JSON-LD schemas while keeping baseline tags clean
    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((node) => node.remove());

    const parsedSchemas: Record<string, unknown>[] = JSON.parse(schemaJson);
    parsedSchemas.forEach((schema, idx) => {
      const script = document.createElement("script");
      script.type = "application/ld+json";
      script.setAttribute("data-seo-schema", `schema-${idx}`);
      script.textContent = JSON.stringify(schema);
      document.head.appendChild(script);
    });

    if (!robots.toLowerCase().includes("noindex")) {
      trackPageView(canonicalPath || window.location.pathname, title);
    }
  }, [title, description, canonicalPath, canonicalUrl, robots, ogType, ogImage, ogImageAlt, schemaJson]);

  return null;
}
