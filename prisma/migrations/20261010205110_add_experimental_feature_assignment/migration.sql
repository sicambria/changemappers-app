-- CreateTable
CREATE TABLE "ExperimentalFeatureAssignment" (
    "id" TEXT NOT NULL,
    "featureSlug" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "ExperimentalFeatureAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExperimentalFeatureAssignment_userId_idx" ON "ExperimentalFeatureAssignment"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ExperimentalFeatureAssignment_featureSlug_userId_key" ON "ExperimentalFeatureAssignment"("featureSlug", "userId");

-- AddForeignKey
ALTER TABLE "ExperimentalFeatureAssignment" ADD CONSTRAINT "ExperimentalFeatureAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
