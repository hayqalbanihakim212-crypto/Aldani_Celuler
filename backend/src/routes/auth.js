const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const {
  login,
  refreshSession,
  logout,
  me,
  changePassword,
} = require("../controllers/authController");
const {
  registerOptions,
  registerVerify,
  loginOptions,
  loginVerify,
} = require("../controllers/webauthnController");
const { requireAuth } = require("../middleware/auth");
const { requireLoginCaptcha, requirePasswordChangeCaptcha } = require("../middleware/qxPassport");

const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Terlalu banyak percobaan ubah password. Coba lagi nanti." },
});

router.post("/login", requireLoginCaptcha, login);
router.post("/refresh", refreshSession);
router.post("/logout", logout);
router.get("/me", requireAuth, me);
router.post("/me", requireAuth, me);
router.post("/change-password", requireAuth, passwordChangeLimiter, requirePasswordChangeCaptcha, changePassword);
router.post("/webauthn/register/options", requireAuth, registerOptions);
router.post("/webauthn/register/verify", requireAuth, registerVerify);
router.post("/webauthn/login/options", loginOptions);
router.post("/webauthn/login/verify", loginVerify);

module.exports = router;
