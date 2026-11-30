import test from "node:test";
import assert from "node:assert/strict";
import { googleReviewStatistics } from "../src/utils/googleReviews.js";

test("renders the verified provider count exactly, including increases and decreases", () => {
  assert.deepEqual(googleReviewStatistics({ googleRating: "5", googleReviewCount: "651", googleReviewVerified: "true" }), {
    rating: "5.0", reviewCount: 651, formattedReviewCount: "651",
  });
  assert.equal(googleReviewStatistics({ googleRating: "4.8", googleReviewCount: "649", googleReviewVerified: "true" }).reviewCount, 649);
});

test("does not display stale or unverified Google aggregate values", () => {
  assert.equal(googleReviewStatistics({ googleRating: "5", googleReviewCount: "651", googleReviewVerified: "false" }), null);
  assert.equal(googleReviewStatistics({ googleRating: "5", googleReviewCount: "not-a-number", googleReviewVerified: "true" }), null);
});
