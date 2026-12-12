import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { BUSINESS_NAME, normalizeBusinessCopy } from "../../utils/branding.js";
import { COMPANY_SOCIAL_IMAGE_URL } from "../../utils/brandingAssets.js";

const SITE_URL = "https://jaygurudevelectricals.com";
const SOCIAL_IMAGE_URL = COMPANY_SOCIAL_IMAGE_URL;

export function getPublicImageUrl(image) {
  if (!image) return SOCIAL_IMAGE_URL;
  const value = String(image).trim();
  if (value.startsWith("/uploads/") || value.startsWith("uploads/")) {
    return new URL(value.replace(/^\/+/, ""), `${SITE_URL}/`).href;
  }
  try {
    const url = new URL(value, `${SITE_URL}/`);
    return url.protocol === "https:" ? url.href : SOCIAL_IMAGE_URL;
  } catch {
    return SOCIAL_IMAGE_URL;
  }
}

function setMeta(attribute, key, content) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.setAttribute("content", content);
}

function removeMeta(attribute, key) {
  document.head.querySelector(`meta[${attribute}="${key}"]`)?.remove();
}

export default function Seo({
  title,
  description,
  canonicalPath,
  image,
  imageAlt,
  type = "website",
  schema,
  noindex = false,
}) {
  const location = useLocation();

  useEffect(() => {
    const canonicalUrl = new URL(canonicalPath || location.pathname, `${SITE_URL}/`).href;
    const imageUrl = getPublicImageUrl(image);
    const pageTitle = normalizeBusinessCopy(title || `${BUSINESS_NAME} | Electrical Products & Solutions`);
    const pageDescription = normalizeBusinessCopy(description || `Explore quality electrical products, brands and electrical solutions at ${BUSINESS_NAME}.`);
    const pageImageAlt = normalizeBusinessCopy(imageAlt || pageTitle);

    document.title = pageTitle;
    setMeta("name", "description", pageDescription);
    setMeta("name", "robots", noindex ? "noindex,nofollow" : "index,follow");
    setMeta("property", "og:title", pageTitle);
    setMeta("property", "og:description", pageDescription);
    setMeta("property", "og:image", imageUrl);
    if (!image) {
      setMeta("property", "og:image:secure_url", imageUrl);
      setMeta("property", "og:image:type", "image/jpeg");
      setMeta("property", "og:image:width", "1200");
      setMeta("property", "og:image:height", "630");
    } else {
      ["og:image:secure_url", "og:image:type", "og:image:width", "og:image:height"]
        .forEach((key) => removeMeta("property", key));
    }
    setMeta("property", "og:image:alt", pageImageAlt);
    setMeta("property", "og:url", canonicalUrl);
    setMeta("property", "og:type", type);
    setMeta("property", "og:site_name", BUSINESS_NAME);
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", pageTitle);
    setMeta("name", "twitter:description", pageDescription);
    setMeta("name", "twitter:image", imageUrl);

    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    canonical.href = canonicalUrl;

    const structuredData = document.getElementById("page-structured-data");
    if (schema) {
      const script = structuredData || document.createElement("script");
      script.id = "page-structured-data";
      script.type = "application/ld+json";
      script.textContent = JSON.stringify({ ...schema, url: canonicalUrl, image: imageUrl });
      if (!structuredData) document.head.append(script);
    } else {
      structuredData?.remove();
    }
  }, [canonicalPath, description, image, imageAlt, location.pathname, noindex, schema, title, type]);

  return null;
}
