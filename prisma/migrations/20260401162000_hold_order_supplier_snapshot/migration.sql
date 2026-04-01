ALTER TABLE `hold_orders`
  ADD COLUMN `supplier_name_snapshot` VARCHAR(100) NULL AFTER `buyer_name_snapshot`;
