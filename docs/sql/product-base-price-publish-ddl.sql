-- 基础价格类软下架字段
-- 执行后需要 npx prisma generate 并重启服务。

ALTER TABLE product_base_price
  ADD COLUMN is_published TINYINT(1) NOT NULL DEFAULT 1 AFTER profitWithoutTax;

CREATE INDEX idx_product_base_price_published_type
  ON product_base_price (is_published, productType);
