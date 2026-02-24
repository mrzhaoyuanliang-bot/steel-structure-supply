-- CreateTable
CREATE TABLE `product_slug_redirect` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productId` INT NOT NULL,
  `oldSlug` VARCHAR(255) NOT NULL,
  `newSlug` VARCHAR(255) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uk_product_slug_redirect_old` (`oldSlug`),
  INDEX `idx_product_slug_redirect_product` (`productId`),
  INDEX `idx_product_slug_redirect_new` (`newSlug`),
  CONSTRAINT `product_slug_redirect_productId_fkey`
    FOREIGN KEY (`productId`) REFERENCES `product`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
