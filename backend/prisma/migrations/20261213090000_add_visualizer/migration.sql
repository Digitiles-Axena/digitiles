-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AssetSource" AS ENUM ('CATALOGUE_CROP', 'MANUFACTURER', 'PHOTO');

-- CreateEnum
CREATE TYPE "DesignMode" AS ENUM ('PHOTO', 'ROOM3D', 'AR_SNAPSHOT');

-- CreateEnum
CREATE TYPE "VizEventType" AS ENUM ('TRY', 'SAVE', 'SHARE', 'RFQ', 'CART');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "colour" TEXT,
ADD COLUMN     "length_mm" INTEGER,
ADD COLUMN     "pattern" TEXT,
ADD COLUMN     "style_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "surfaces" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "thickness_mm" DECIMAL(5,2),
ADD COLUMN     "width_mm" INTEGER;

-- CreateTable
CREATE TABLE "visualizer_assets" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "status" "AssetStatus" NOT NULL DEFAULT 'DRAFT',
    "source" "AssetSource" NOT NULL,
    "source_ref" TEXT,
    "width_mm" INTEGER NOT NULL,
    "length_mm" INTEGER NOT NULL,
    "surfaces" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "finish" TEXT,
    "roughness" DECIMAL(3,2),
    "allow_rotation" BOOLEAN NOT NULL DEFAULT true,
    "uploaded_by_id" INTEGER NOT NULL,
    "reviewed_by_id" INTEGER,
    "review_note" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "visualizer_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visualizer_faces" (
    "id" SERIAL NOT NULL,
    "asset_id" INTEGER NOT NULL,
    "index" INTEGER NOT NULL,
    "r2_key" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,

    CONSTRAINT "visualizer_faces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "designs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "mode" "DesignMode" NOT NULL,
    "room_type" TEXT NOT NULL,
    "style" TEXT,
    "photo_key" TEXT,
    "photo_w" INTEGER,
    "photo_h" INTEGER,
    "camera" JSONB,
    "room" JSONB,
    "surfaces" JSONB NOT NULL,
    "thumb_key" TEXT,
    "share_token" TEXT,
    "shared_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "designs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visualizer_events" (
    "id" SERIAL NOT NULL,
    "type" "VizEventType" NOT NULL,
    "product_id" INTEGER,
    "session_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visualizer_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "visualizer_assets_product_id_status_idx" ON "visualizer_assets"("product_id", "status");

-- CreateIndex
CREATE INDEX "visualizer_assets_status_idx" ON "visualizer_assets"("status");

-- CreateIndex
CREATE UNIQUE INDEX "visualizer_faces_asset_id_index_key" ON "visualizer_faces"("asset_id", "index");

-- CreateIndex
CREATE UNIQUE INDEX "designs_share_token_key" ON "designs"("share_token");

-- CreateIndex
CREATE INDEX "designs_user_id_idx" ON "designs"("user_id");

-- CreateIndex
CREATE INDEX "visualizer_events_product_id_type_created_at_idx" ON "visualizer_events"("product_id", "type", "created_at");

-- AddForeignKey
ALTER TABLE "visualizer_assets" ADD CONSTRAINT "visualizer_assets_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visualizer_assets" ADD CONSTRAINT "visualizer_assets_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visualizer_assets" ADD CONSTRAINT "visualizer_assets_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visualizer_faces" ADD CONSTRAINT "visualizer_faces_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "visualizer_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "designs" ADD CONSTRAINT "designs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

