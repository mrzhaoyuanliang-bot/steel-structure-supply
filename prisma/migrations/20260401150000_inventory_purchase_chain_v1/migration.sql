ALTER TABLE `hold_order_items`
  ADD COLUMN `product_category_snapshot` VARCHAR(100) NULL AFTER `productNameSnapshot`,
  ADD COLUMN `original_spec_snapshot` VARCHAR(255) NULL AFTER `product_category_snapshot`,
  ADD COLUMN `thickness_snapshot` VARCHAR(100) NULL AFTER `specSnapshot`;

CREATE TABLE `inventories` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `contract_id` INT NULL,
  `hold_order_id` INT NULL,
  `source_type` VARCHAR(40) NOT NULL,
  `source_id` INT NULL,
  `product_name` VARCHAR(191) NOT NULL,
  `product_category` VARCHAR(100) NULL,
  `original_spec` VARCHAR(255) NULL,
  `current_spec` VARCHAR(255) NULL,
  `thickness` VARCHAR(100) NULL,
  `quantity` DECIMAL(14, 3) NOT NULL,
  `unit` VARCHAR(20) NOT NULL,
  `weight` DECIMAL(14, 3) NULL,
  `piece_count` INT NULL,
  `is_converted` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_inventory_user_contract` (`user_id`, `contract_id`),
  KEY `idx_inventory_hold_order` (`hold_order_id`),
  KEY `idx_inventory_source` (`source_type`, `source_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `inventory_conversions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `from_inventory_id` INT NOT NULL,
  `to_inventory_id` INT NOT NULL,
  `source_spec` VARCHAR(255) NULL,
  `target_spec` VARCHAR(255) NULL,
  `convert_quantity` DECIMAL(14, 3) NOT NULL,
  `loss_quantity` DECIMAL(14, 3) NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_inventory_conversions_from` (`from_inventory_id`),
  KEY `idx_inventory_conversions_to` (`to_inventory_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `purchase_orders` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `contract_id` INT NULL,
  `hold_order_id` INT NULL,
  `inventory_id` INT NULL,
  `product_name` VARCHAR(191) NOT NULL,
  `spec` VARCHAR(255) NULL,
  `quantity` DECIMAL(14, 3) NOT NULL,
  `unit` VARCHAR(20) NOT NULL,
  `supplier` VARCHAR(100) NULL,
  `unit_price` DECIMAL(12, 2) NULL,
  `total_amount` DECIMAL(14, 2) NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_purchase_orders_user_contract` (`user_id`, `contract_id`),
  KEY `idx_purchase_orders_inventory` (`inventory_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
