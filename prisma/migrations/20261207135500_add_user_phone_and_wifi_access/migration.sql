-- AlterTable
ALTER TABLE "User" ADD COLUMN "phone" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- AlterTable
ALTER TABLE "BusinessSettings" ADD COLUMN "wifiAccessEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "wifiNetworkUrl" TEXT;
