-- Consolidate existing rows so each competence keeps a single record.
DELETE FROM "saldosfinanceiro" a
USING "saldosfinanceiro" b
WHERE a."ano" = b."ano"
  AND a."mes" = b."mes"
  AND a."id" > b."id";

-- Drop user breakdown
ALTER TABLE "saldosfinanceiro" DROP CONSTRAINT IF EXISTS "saldosfinanceiro_userId_fkey";
DROP INDEX IF EXISTS "saldosfinanceiro_userId_ano_mes_key";
ALTER TABLE "saldosfinanceiro" DROP COLUMN IF EXISTS "userId";

-- Competence key is year and month
CREATE UNIQUE INDEX IF NOT EXISTS "saldosfinanceiro_ano_mes_key" ON "saldosfinanceiro"("ano", "mes");
