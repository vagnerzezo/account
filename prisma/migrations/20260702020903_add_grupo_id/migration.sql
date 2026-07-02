-- AlterTable
ALTER TABLE "Gasto" ADD COLUMN     "grupoId" TEXT;

-- CreateIndex
CREATE INDEX "Gasto_grupoId_idx" ON "Gasto"("grupoId");
