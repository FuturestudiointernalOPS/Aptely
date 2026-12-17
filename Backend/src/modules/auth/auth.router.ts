import { Request, Router } from "express";
import rateLimit from "express-rate-limit";
import { authRateLimiter, credentialRateLimiter } from "@/middleware/rateLimiter.middleware";
import { authGuard, type AuthenticatedRequest } from "@/middleware/auth.middleware";
import { validate } from "@/middleware/validate.middleware";
import {
  registerSchema,
  requestOtpSchema,
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  deleteMyAccountSchema,
  changePasswordSchema,
} from "./auth.schema";
import {
  register,
  requestSignupOtp,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  getMe,
  deleteMyAccount,
  googleAuthUrl,
  presignAvatarUpload,
  setAvatar,
  changeMyPassword,
} from "./auth.controller";
const router = Router();

// Brute-force guard on the current-password check. Runs after authGuard and is keyed
// per user: every call reaches the backend from the same Next.js proxy IP.
const passwordChangeRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => `user:${(req as AuthenticatedRequest).user?.id ?? "unknown"}`,
  message: {
    error: "Too many password change attempts, please try again later.",
  },
});

router.get("/google", googleAuthUrl);

/**
 * @route   POST /auth/register
 * @desc    Create a new account
 * @access  Public
 * @rateLimit authRateLimiter (20 req / 15 min)
 *
 * Body: { email, password, fullName }
 * Returns: { user, session }
 */
router.post("/register/request-otp", authRateLimiter, validate(requestOtpSchema), requestSignupOtp);
router.post("/register", authRateLimiter, validate(registerSchema), register);

/**
 * @route   POST /auth/login
 * @desc    Sign in with email + password
 * @access  Public
 * @rateLimit credentialRateLimiter (20 failed attempts / 15 min)
 *
 * Body: { email, password }
 * Returns: { user, session }
 */
router.post("/login", credentialRateLimiter, validate(loginSchema), login);

/**
 * @route   POST /auth/refresh
 * @desc    Rotate refresh token and get a new access token
 * @access  Public (uses refresh token as credential)
 *
 * Body: { refreshToken }
 * Returns: { session }
 */
router.post("/refresh", credentialRateLimiter, validate(refreshSchema), refresh);

/**
 * @route   POST /auth/logout
 * @desc    Revoke the authenticated user's session(s)
 * @access  Private — requires valid Bearer access token
 *
 * Headers: Authorization: Bearer <accessToken>
 * Returns: { message }
 */
router.post("/logout", authGuard, logout);
router.post("/forgot-password", authRateLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post("/reset-password", authRateLimiter, validate(resetPasswordSchema), resetPassword);

/**
 * @route   GET /auth/me
 * @desc    Get the current authenticated user's profile
 * @access  Private — requires valid Bearer access token
 *
 * Headers: Authorization: Bearer <accessToken>
 * Returns: { id, email, fullName, institutionId, avatarUrl }
 */
router.get("/me", authGuard, getMe);
router.delete("/me", authGuard, validate(deleteMyAccountSchema), deleteMyAccount);

/**
 * @route   POST /auth/me/password
 * @desc    Change the password (current password required); revokes the other sessions
 * @access  Private — requires valid Bearer access token
 *
 * Body: { currentPassword, newPassword }
 * Returns: { message }
 */
router.post(
  "/me/password",
  authGuard,
  passwordChangeRateLimiter,
  validate(changePasswordSchema),
  changeMyPassword
);
router.post("/avatar/presign", authGuard, presignAvatarUpload);
router.post("/avatar", authGuard, setAvatar);

export { router as authRouter };
