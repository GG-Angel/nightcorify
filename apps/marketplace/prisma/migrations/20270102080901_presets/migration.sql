-- CreateEnum
CREATE TYPE "preset_mode" AS ENUM ('full', 'limited');

-- CreateTable
CREATE TABLE "preset" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" "preset_mode" NOT NULL,
    "settings" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "preset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preset_like" (
    "presetId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "preset_like_pkey" PRIMARY KEY ("presetId","userId")
);

-- CreateTable
CREATE TABLE "preset_download" (
    "presetId" TEXT NOT NULL,
    "visitorHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "preset_download_pkey" PRIMARY KEY ("presetId","visitorHash")
);

-- CreateIndex
CREATE INDEX "preset_authorId_idx" ON "preset"("authorId");

-- CreateIndex
CREATE INDEX "preset_like_userId_idx" ON "preset_like"("userId");

-- AddForeignKey
ALTER TABLE "preset" ADD CONSTRAINT "preset_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preset_like" ADD CONSTRAINT "preset_like_presetId_fkey" FOREIGN KEY ("presetId") REFERENCES "preset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preset_like" ADD CONSTRAINT "preset_like_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preset_download" ADD CONSTRAINT "preset_download_presetId_fkey" FOREIGN KEY ("presetId") REFERENCES "preset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
