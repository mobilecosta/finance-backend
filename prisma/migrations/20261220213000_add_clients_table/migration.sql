CREATE TABLE IF NOT EXISTS "clients" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL DEFAULT 1,
    "userId" VARCHAR(64) NOT NULL,
    "cpfCnpj" VARCHAR(20) NOT NULL,
    "nomeRazaoSocial" VARCHAR(200) NOT NULL,
    "nomeFantasia" VARCHAR(200),
    "inscricaoEstadual" VARCHAR(40),
    "inscricaoMunicipal" VARCHAR(40),
    "fone" VARCHAR(30),
    "email" VARCHAR(320),
    "logradouro" VARCHAR(200),
    "numero" VARCHAR(30),
    "complemento" VARCHAR(100),
    "bairro" VARCHAR(100),
    "codigoMunicipio" VARCHAR(10),
    "cidade" VARCHAR(100),
    "uf" VARCHAR(2),
    "cep" VARCHAR(15),
    "codigoPais" VARCHAR(10) DEFAULT '1058',
    "pais" VARCHAR(60) DEFAULT 'Brasil',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "clients_userId_idx" ON "clients"("userId");
CREATE INDEX IF NOT EXISTS "clients_cpfCnpj_idx" ON "clients"("cpfCnpj");

DO $$ BEGIN
  ALTER TABLE "clients" ADD CONSTRAINT "clients_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "clients" ADD CONSTRAINT "clients_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("openId") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
