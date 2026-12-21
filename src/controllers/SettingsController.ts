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
}
