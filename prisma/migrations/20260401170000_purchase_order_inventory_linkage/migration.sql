ALTER TABLE `purchase_orders`
  ADD COLUMN `user_id` INT NULL AFTER `source_loading_order_id`,
  ADD COLUMN `contract_id` INT NULL AFTER `user_id`,
  ADD COLUMN `hold_order_id` INT NULL AFTER `contract_id`,
  ADD COLUMN `inventory_id` INT NULL AFTER `hold_order_id`,
  ADD COLUMN `supplier_name_snapshot` VARCHAR(100) NULL AFTER `inventory_id`;

ALTER TABLE `purchase_orders`
  ADD KEY `idx_purchase_orders_user_inventory` (`user_id`, `inventory_id`),
  ADD KEY `idx_purchase_orders_contract` (`contract_id`),
  ADD KEY `idx_purchase_orders_hold_order` (`hold_order_id`);
