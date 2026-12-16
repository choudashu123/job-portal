import sanitizeHtml from "sanitize-html";

const ALLOWED_TAGS = [
  "p",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "ul",
  "ol",
  "li",
  "h2",
  "h3",
  "h4",
  "a",
  "code",
  "blockquote",
];

/**
 * Dual-layer allowlist HTML sanitizer (used on BOTH ingest and render).
 * Strips scripts, iframes, styles, event handlers, data: URLs, and javascript: URIs.
 */
export function sanitizeJobHtml(dirty: string): string {
  return sanitizeHtml(dirty || "", {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "rel", "target"],
    },
    allowedSchemes: ["https", "mailto"],
    transformTags: {
      a: (tagName, attribs): sanitizeHtml.Tag => {
        const href = attribs.href || "";
        if (!/^https:\/\//i.test(href) && !/^mailto:/i.test(href)) {
          return { tagName: "span", attribs: {} as sanitizeHtml.Attributes };
        }
        return {
          tagName,
          attribs: {
            href,
            rel: "noopener noreferrer nofollow",
            target: "_blank",
          },
        };
      },
    },
    disallowedTagsMode: "discard",
  }).trim();
}

export function stripHtmlToText(html: string): string {
  return sanitizeHtml(html || "", {
    allowedTags: [],
    allowedAttributes: {},
  })
    .replace(/\s+/g, " ")
    .trim();
}
