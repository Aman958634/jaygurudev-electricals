export function googleReviewStatistics(business = {}) {
  const rating = Number(business.googleRating);
  const reviewCount = Number(business.googleReviewCount);
  const verified = String(business.googleReviewVerified).toLowerCase() === "true";
  const available = verified
    && Number.isFinite(rating) && rating >= 1 && rating <= 5
    && Number.isInteger(reviewCount) && reviewCount >= 0;

  if (!available) return null;
  return {
    rating: rating.toFixed(1),
    reviewCount,
    formattedReviewCount: new Intl.NumberFormat("en-IN").format(reviewCount),
  };
}
