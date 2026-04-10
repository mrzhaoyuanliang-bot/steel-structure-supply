CREATE TABLE `purchase_payment_records` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `payment_no` VARCHAR(50) NOT NULL,
  `purchase_order_id` INT NOT NULL,
  `contract_id` INT NULL,
  `user_id` INT NOT NULL,
  `supplier_name` VARCHAR(100) NULL,
  `payment_date` DATETIME(3) NOT NULL,
  `payment_method` VARCHAR(30) NOT NULL,
  `amount` DECIMAL(12, 2) NOT NULL,
  `account_name` VARCHAR(100) NULL,
  `account_no` VARCHAR(100) NULL,
  `remark` VARCHAR(255) NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'POSTED',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_purchase_payment_records_no` (`payment_no`),
  KEY `idx_purchase_payment_records_purchase_order` (`purchase_order_id`),
  KEY `idx_purchase_payment_records_contract` (`contract_id`),
  KEY `idx_purchase_payment_records_user_created` (`user_id`, `created_at`),
  CONSTRAINT `fk_purchase_payment_records_purchase_order`
    FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
