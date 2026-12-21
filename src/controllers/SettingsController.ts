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

export class SettingsController {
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

      if (!row?.value) {
        return res.json({ environments: {} });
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
        return res.json({ environments });
      } catch {
        return res.json({ environments: {} });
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
    const ambiente = req.body?.ambiente === 'producao' ? 'producao' : 'homologacao';

    if (!digits) {
      return res.status(400).json({ message: 'CPF/CNPJ da empresa é obrigatório.' });
    }

    try {
      const prisma = await getPrisma();
      const existing = await prisma.appSetting.findUnique({
        where: { userId_key: { userId, key: COMPANY_ACBR_ENVS_SETTING_KEY } },
      });

      let environments: Record<string, 'homologacao' | 'producao'> = {};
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

      environments[digits] = ambiente;
      const payload = JSON.stringify(environments);

      await prisma.appSetting.upsert({
        where: { userId_key: { userId, key: COMPANY_ACBR_ENVS_SETTING_KEY } },
        update: { value: payload },
        create: {
          tenantId,
          userId,
          key: COMPANY_ACBR_ENVS_SETTING_KEY,
          value: payload,
        },
      });

      res.json({ cpfCnpj: digits, ambiente, environments });
    } catch (error) {
      console.error('saveCompanyAcbrEnvironment error:', error);
      res.status(500).json({ message: 'Erro ao salvar ambiente ACBr da empresa.' });
    }
  }
}
