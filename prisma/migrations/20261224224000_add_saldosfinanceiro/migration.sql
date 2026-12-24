-- CreateTable
CREATE TABLE IF NOT EXISTS "saldosfinanceiro" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL DEFAULT 1,
    "userId" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "totalEntradas" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "totalSaidas" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "saldoAnterior" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "saldo" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saldosfinanceiro_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "saldosfinanceiro_userId_ano_mes_key" ON "saldosfinanceiro"("userId", "ano", "mes");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'saldosfinanceiro_tenantId_fkey') THEN
        ALTER TABLE "saldosfinanceiro" ADD CONSTRAINT "saldosfinanceiro_tenantId_fkey"
            FOREIGN KEY ("tenantId") REFERENCES "tenants"("tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'saldosfinanceiro_userId_fkey') THEN
        ALTER TABLE "saldosfinanceiro" ADD CONSTRAINT "saldosfinanceiro_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "users"("openId") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
