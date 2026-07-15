-- Expand RFQ content storage without changing existing data or other columns.
ALTER TABLE `ContactRequest`
  MODIFY COLUMN `message` TEXT NULL;
