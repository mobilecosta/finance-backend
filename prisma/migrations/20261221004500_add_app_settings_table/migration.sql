-- CreateTable
CREATE TABLE IF NOT EXISTS "app_settings" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL DEFAULT 1,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "app_settings_userId_key_key" ON "app_settings"("userId", "key");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'app_settings_tenantId_fkey') THEN
        ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_tenantId_fkey"
            FOREIGN KEY ("tenantId") REFERENCES "tenants"("tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'app_settings_userId_fkey') THEN
        ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "users"("openId") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
