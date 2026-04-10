CREATE TABLE `purchase_order_payment_adjustments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `purchase_order_id` INT NOT NULL,
  `accepted_shortfall_amount` DECIMAL(12, 2) NULL,
  `remark` VARCHAR(255) NULL,
  `closed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_purchase_order_payment_adjustments_order` (`purchase_order_id`),
  KEY `idx_purchase_order_payment_adjustments_closed` (`closed_at`),
  CONSTRAINT `fk_purchase_order_payment_adjustments_order`
    FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
