-- Add banner title/subtitle fields for homepage hero text decoupling
ALTER TABLE `site_settings`
  ADD COLUMN `banner_title` VARCHAR(191) NULL,
  ADD COLUMN `banner_subtitle` VARCHAR(191) NULL;
