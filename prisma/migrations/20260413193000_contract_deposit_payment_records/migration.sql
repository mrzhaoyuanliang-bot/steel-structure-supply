ALTER TABLE `payment_records`
  MODIFY COLUMN `settlement_order_id` INT NULL,
  ADD COLUMN `payment_type` VARCHAR(20) NOT NULL DEFAULT 'GOODS' AFTER `payment_method`;
