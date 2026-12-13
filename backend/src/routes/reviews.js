const express = require("express");
const { getPublicReviews, submitReview } = require("../controllers/reviewController");
const { requireReviewCaptcha } = require("../middleware/qxPassport");

const router = express.Router();

router.get("/", getPublicReviews);
router.post("/", requireReviewCaptcha, submitReview);

module.exports = router;
