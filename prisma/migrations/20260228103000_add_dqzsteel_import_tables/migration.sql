-- dqzsteel 导入追溯原始表
CREATE TABLE IF NOT EXISTS `dqzsteel_raw_prices` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `batch_id` VARCHAR(64) NOT NULL,
  `factory_id` VARCHAR(64) NULL,
  `factory_name` VARCHAR(128) NOT NULL,
  `source_key` VARCHAR(120) NULL,
  `product_type` VARCHAR(50) NOT NULL,
  `dqz_product_name` VARCHAR(100) NOT NULL,
  `spec` VARCHAR(100) NOT NULL,
  `base_price` DECIMAL(10,2) NOT NULL,
  `final_price_tax` DECIMAL(10,2) NULL,
  `final_price_net` DECIMAL(10,2) NULL,
  `price_yesterday` DECIMAL(10,2) NULL,
  `pack` VARCHAR(120) NULL,
  `remark` VARCHAR(255) NULL,
  `dqz_updated_at` VARCHAR(32) NULL,
  `warehouse_name` VARCHAR(100) NULL,
  `raw_json` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `idx_dqz_raw_batch` (`batch_id`),
  INDEX `idx_dqz_raw_product_factory` (`product_type`, `factory_name`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 导入批次日志表
CREATE TABLE IF NOT EXISTS `import_batch_logs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `batch_id` VARCHAR(64) NOT NULL,
  `source` VARCHAR(50) NOT NULL,
  `payload_count` INT NOT NULL,
  `created_count` INT NOT NULL,
  `updated_count` INT NOT NULL,
  `skipped_count` INT NOT NULL,
  `error_count` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uk_import_batch_id` (`batch_id`),
  INDEX `idx_import_batch_source_time` (`source`, `created_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
