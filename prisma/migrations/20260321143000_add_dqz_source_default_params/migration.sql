ALTER TABLE `dqz_import_sources`
  ADD COLUMN `latitude` DOUBLE NULL AFTER `warehouse_name`,
  ADD COLUMN `longitude` DOUBLE NULL AFTER `latitude`,
  ADD COLUMN `tax_rate` DOUBLE NULL AFTER `longitude`,
  ADD COLUMN `profit_with_tax` DOUBLE NULL AFTER `tax_rate`,
  ADD COLUMN `profit_without_tax` DOUBLE NULL AFTER `profit_with_tax`,
  ADD COLUMN `is_tax_included` TINYINT(1) NOT NULL DEFAULT 1 AFTER `profit_without_tax`;
