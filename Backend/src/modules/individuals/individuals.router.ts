import { Router } from "express";
import multer from "multer";
import { authGuard, requirePersonalWorkspace } from "@/middleware/auth.middleware";
import { requirePermission } from "@/middleware/permissions.middleware";
import { validate } from "@/middleware/validate.middleware";
import { exportSettingsSchema, upsertIndividualProfileSchema } from "./individuals.schema";
import {
  getMyIndividualProfile,
  upsertMyIndividualProfile,
  getMyApplications,
  getMyApplicationInterview,
  getMyOffers,
  getMyOffer,
  getExportToken,
  createExportToken,
  updateExportSettings,
  revokeExportToken,
  exportMyData,
  getPublicProfile,
  getPublicProfileCv,
  getCandidateProfileForHR,
  uploadCv,
  deleteCv,
} from "./individuals.controller";

const router = Router();
const ALLOWED_CV_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_CV_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`MIME type not allowed: ${file.mimetype}`));
    }
  },
});

router.get("/me",               authGuard, requirePersonalWorkspace, getMyIndividualProfile);
router.put("/me",               authGuard, requirePersonalWorkspace, validate(upsertIndividualProfileSchema), upsertMyIndividualProfile);
router.get("/me/applications",  authGuard, requirePersonalWorkspace, getMyApplications);
router.get("/me/applications/:appId/interview", authGuard, requirePersonalWorkspace, getMyApplicationInterview);
router.get("/me/offers",        authGuard, requirePersonalWorkspace, getMyOffers);
router.get("/me/offers/:offerId", authGuard, requirePersonalWorkspace, getMyOffer);
router.get("/me/export",        authGuard, requirePersonalWorkspace, getExportToken);
router.post("/me/export",       authGuard, requirePersonalWorkspace, createExportToken);
router.patch("/me/export",      authGuard, requirePersonalWorkspace, validate(exportSettingsSchema), updateExportSettings);
router.delete("/me/export",     authGuard, requirePersonalWorkspace, revokeExportToken);
router.get("/me/data-export",   authGuard, exportMyData);
router.post("/me/upload-cv",    authGuard, requirePersonalWorkspace, upload.single("file"), uploadCv);
router.delete("/me/cv",          authGuard, requirePersonalWorkspace, deleteCv);

// Public — no auth
router.get("/public/profile/:token", getPublicProfile);
router.get("/public/profile/:token/cv", getPublicProfileCv);

router.get("/:userId/profile", authGuard, requirePermission("applications.view"), getCandidateProfileForHR);

export default router;
