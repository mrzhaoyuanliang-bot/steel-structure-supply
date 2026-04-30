-- 每日价格表新闻数据表
-- 执行后请运行：npx prisma generate，并重启服务。

CREATE TABLE IF NOT EXISTS `daily_price_reports` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `news_id` INT NOT NULL,
  `slug` VARCHAR(180) NOT NULL,
  `report_date` DATE NOT NULL,
  `area` VARCHAR(50) NOT NULL,
  `product_type` VARCHAR(50) NOT NULL,
  `title` VARCHAR(220) NOT NULL,
  `summary` VARCHAR(500) NULL,
  `analysis` TEXT NULL,
  `purchase_advice` TEXT NULL,
  `seo_title` VARCHAR(220) NULL,
  `seo_description` VARCHAR(500) NULL,
  `seo_keywords` VARCHAR(500) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_daily_price_reports_main` (`report_date`, `area`, `product_type`),
  UNIQUE KEY `uk_daily_price_reports_slug` (`slug`),
  KEY `idx_daily_price_reports_news` (`news_id`),
  KEY `idx_daily_price_reports_lookup` (`report_date`, `product_type`, `area`),
  KEY `idx_daily_price_reports_type_date` (`product_type`, `report_date`),
  CONSTRAINT `fk_daily_price_reports_news`
    FOREIGN KEY (`news_id`) REFERENCES `news` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `daily_price_report_items` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `report_id` INT NOT NULL,
  `product_name` VARCHAR(100) NOT NULL,
  `spec` VARCHAR(100) NOT NULL,
  `material` VARCHAR(50) NULL,
  `tax_price` DECIMAL(10,2) NULL,
  `net_price` DECIMAL(10,2) NULL,
  `warehouse_name` VARCHAR(100) NULL,
  `change_amount` DECIMAL(10,2) NULL,
  `source_table` VARCHAR(50) NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_common` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_daily_price_report_items_report` (`report_id`),
  KEY `idx_daily_price_report_items_common` (`report_id`, `is_common`, `sort_order`),
  KEY `idx_daily_price_report_items_spec` (`product_name`, `spec`, `material`),
  CONSTRAINT `fk_daily_price_report_items_report`
    FOREIGN KEY (`report_id`) REFERENCES `daily_price_reports` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
