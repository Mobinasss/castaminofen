-- مرحله ۸: تکمیل هویت اجتماعی شنونده؛ تغییرات صرفاً افزایشی هستند.
ALTER TABLE "user_profiles" ADD COLUMN "coverKey" VARCHAR(512);
ALTER TABLE "user_profiles" ADD COLUMN "showInterests" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_profiles" ADD COLUMN "showSubscriptions" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_profiles" ADD COLUMN "showPlaylists" BOOLEAN NOT NULL DEFAULT true;
