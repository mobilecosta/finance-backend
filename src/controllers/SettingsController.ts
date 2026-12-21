import { getPrisma } from '../lib/prisma.js';

type Res = {
  status(code: number): Res;
  json(body: any): void;
};

type Req = {
  body?: any;
  query: any;
  params: any;
  user?: any;
};

const ACBR_SETTING_KEY = 'acbr_credentials';
const MIGRATION_TABS_SETTING_KEY = 'migration_tabs';
const COMPANY_ACBR_ENVS_SETTING_KEY = 'company_acbr_environments';
const COMPANY_ACBR_PROVIDERS_SETTING_KEY = 'company_acbr_providers';

export class SettingsController {
  private async readCompanyProviders(
    prisma: any,
    userId: string
  ): Promise<Record<string, 'nacional' | 'padrao'>> {
    const row = await prisma.appSetting.findUnique({
      where: { userId_key: { userId, key: COMPANY_ACBR_PROVIDERS_SETTING_KEY } },
    });
    const providers: Record<string, 'nacional' | 'padrao'> = {};
    if (!row?.value) return providers;
    try {
      const parsed = JSON.parse(row.value);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (v === 'padrao' || v === 'nacional') {
            providers[k] = v;
          }
        }
      }
    } catch {
      return {};
    }
    return providers;
  }

  async getAcbrSettings(req: Req, res: Res) {
    const userId = String(req.user.id);
    try {
      const prisma = await getPrisma();
      const row = await prisma.appSetting.findUnique({
        where: { userId_key: { userId, key: ACBR_SETTING_KEY } },
      });

      if (!row?.value) {
        return res.json({ clientId: '', clientSecret: '' });
      }

      try {
        const parsed = JSON.parse(row.value);
        return res.json({
          clientId: String(parsed?.clientId || ''),
          clientSecret: String(parsed?.clientSecret || ''),
        });
      } catch {
        return res.json({ clientId: '', clientSecret: '' });
      }
    } catch (error) {
      console.error('getAcbrSettings error:', error);
      res.status(500).json({ message: 'Erro ao consultar credenciais ACBr.' });
    }
  }

  async saveAcbrSettings(req: Req, res: Res) {
    const userId = String(req.user.id);
    const tenantId = Number(req.user.tenantId) || 1;
    const clientId = String(req.body?.clientId || '').trim();
    const clientSecret = String(req.body?.clientSecret || '').trim();

    if (!clientId || !clientSecret) {
      return res.status(400).json({ message: 'Client ID e Client Secret são obrigatórios.' });
    }

    try {
      const prisma = await getPrisma();
      const payload = JSON.stringify({ clientId, clientSecret });
      await prisma.appSetting.upsert({
        where: { userId_key: { userId, key: ACBR_SETTING_KEY } },
        update: { value: payload },
        create: {
          tenantId,
          userId,
          key: ACBR_SETTING_KEY,
          value: payload,
        },
      });
      res.json({ clientId, clientSecret });
    } catch (error) {
      console.error('saveAcbrSettings error:', error);
      res.status(500).json({ message: 'Erro ao salvar credenciais ACBr.' });
    }
  }

  async deleteAcbrSettings(req: Req, res: Res) {
    const userId = String(req.user.id);
    try {
      const prisma = await getPrisma();
      await prisma.appSetting.deleteMany({
        where: { userId, key: ACBR_SETTING_KEY },
      });
      res.json({ message: 'Credenciais ACBr removidas com sucesso.' });
    } catch (error) {
      console.error('deleteAcbrSettings error:', error);
      res.status(500).json({ message: 'Erro ao remover credenciais ACBr.' });
    }
  }

  async getMigrationTabsSettings(req: Req, res: Res) {
    const userId = String(req.user.id);
    try {
      const prisma = await getPrisma();
      const row = await prisma.appSetting.findUnique({
        where: { userId_key: { userId, key: MIGRATION_TABS_SETTING_KEY } },
      });

      return res.json({ tabsText: row?.value || '' });
    } catch (error) {
      console.error('getMigrationTabsSettings error:', error);
      res.status(500).json({ message: 'Erro ao consultar configuração de abas da migração.' });
    }
  }

  async saveMigrationTabsSettings(req: Req, res: Res) {
    const userId = String(req.user.id);
    const tenantId = Number(req.user.tenantId) || 1;
    const tabsText = String(req.body?.tabsText ?? '').trim();

    try {
      const prisma = await getPrisma();
      await prisma.appSetting.upsert({
        where: { userId_key: { userId, key: MIGRATION_TABS_SETTING_KEY } },
        update: { value: tabsText },
        create: {
          tenantId,
          userId,
          key: MIGRATION_TABS_SETTING_KEY,
          value: tabsText,
        },
      });
      res.json({ tabsText });
    } catch (error) {
      console.error('saveMigrationTabsSettings error:', error);
      res.status(500).json({ message: 'Erro ao salvar configuração de abas da migração.' });
    }
  }

  async getCompanyAcbrEnvironments(req: Req, res: Res) {
    const userId = String(req.user.id);
    try {
      const prisma = await getPrisma();
      const row = await prisma.appSetting.findUnique({
        where: { userId_key: { userId, key: COMPANY_ACBR_ENVS_SETTING_KEY } },
      });

      const providers = await this.readCompanyProviders(prisma, userId);

      if (!row?.value) {
        return res.json({ environments: {}, providers });
      }

      try {
        const parsed = JSON.parse(row.value);
        const environments: Record<string, 'homologacao' | 'producao'> = {};
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (v === 'producao' || v === 'homologacao') {
              environments[k] = v;
            }
          }
        }
        return res.json({ environments, providers });
      } catch {
        return res.json({ environments: {}, providers });
      }
    } catch (error) {
      console.error('getCompanyAcbrEnvironments error:', error);
      res.status(500).json({ message: 'Erro ao consultar ambientes ACBr das empresas.' });
    }
  }

  async saveCompanyAcbrEnvironment(req: Req, res: Res) {
    const userId = String(req.user.id);
    const tenantId = Number(req.user.tenantId) || 1;
    const digits = String(req.body?.cpfCnpj || '').replace(/\D/g, '');
    const hasAmbiente = req.body?.ambiente === 'producao' || req.body?.ambiente === 'homologacao';
    const hasProvedor = req.body?.provedor === 'padrao' || req.body?.provedor === 'nacional';
    const ambiente = req.body?.ambiente === 'producao' ? 'producao' : 'homologacao';
    const provedor = req.body?.provedor === 'padrao' ? 'padrao' : 'nacional';

    if (!digits) {
      return res.status(400).json({ message: 'CPF/CNPJ da empresa é obrigatório.' });
    }
    if (!hasAmbiente && !hasProvedor) {
      return res.status(400).json({ message: 'Informe o ambiente ou o provedor da empresa.' });
    }

    try {
      const prisma = await getPrisma();
      let environments: Record<string, 'homologacao' | 'producao'> = {};
      let providers: Record<string, 'nacional' | 'padrao'> = {};

      const existing = await prisma.appSetting.findUnique({
        where: { userId_key: { userId, key: COMPANY_ACBR_ENVS_SETTING_KEY } },
      });

      if (existing?.value) {
        try {
          const parsed = JSON.parse(existing.value);
          if (parsed && typeof parsed === 'object') {
            environments = { ...parsed };
          }
        } catch {
          environments = {};
        }
      }

      if (hasAmbiente) {
        environments[digits] = ambiente;
        await prisma.appSetting.upsert({
          where: { userId_key: { userId, key: COMPANY_ACBR_ENVS_SETTING_KEY } },
          update: { value: JSON.stringify(environments) },
          create: {
            tenantId,
            userId,
            key: COMPANY_ACBR_ENVS_SETTING_KEY,
            value: JSON.stringify(environments),
          },
        });
      }

      if (hasProvedor) {
        providers = await this.readCompanyProviders(prisma, userId);
        providers[digits] = provedor;
        await prisma.appSetting.upsert({
          where: { userId_key: { userId, key: COMPANY_ACBR_PROVIDERS_SETTING_KEY } },
          update: { value: JSON.stringify(providers) },
          create: {
            tenantId,
            userId,
            key: COMPANY_ACBR_PROVIDERS_SETTING_KEY,
            value: JSON.stringify(providers),
          },
        });
      } else {
        providers = await this.readCompanyProviders(prisma, userId);
      }

      res.json({
        cpfCnpj: digits,
        ambiente: hasAmbiente ? ambiente : environments[digits],
        provedor: providers[digits] || 'nacional',
        environments,
        providers,
      });
    } catch (error) {
      console.error('saveCompanyAcbrEnvironment error:', error);
      res.status(500).json({ message: 'Erro ao salvar ambiente ACBr da empresa.' });
    }
  }
}
