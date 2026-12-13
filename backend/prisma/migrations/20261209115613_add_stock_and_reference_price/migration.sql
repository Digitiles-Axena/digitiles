-- AlterTable
ALTER TABLE "partner_products" ADD COLUMN     "stock_boxes" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "reference_price_per_box" DECIMAL(12,2);
