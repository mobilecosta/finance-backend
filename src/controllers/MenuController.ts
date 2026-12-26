import { fetchMenuRows, buildMenuTree, getMenu } from '../services/menuService.js';

type Res = {
  status(code: number): Res;
  json(body: any): void;
};

type Req = {
  query: any;
};

export class MenuController {
  // Retorna a estrutura bruta de FetchMenuRows (linhas flat do menu)
  async getMenu(req: Req, res: Res) {
    try {
      const codsisParam = req.query?.codsis;
      if (codsisParam === undefined) {
        return res.status(400).json({ error: 'codsis query param is required' });
      }
      const codsis = parseInt(String(codsisParam), 10);
      if (isNaN(codsis)) {
        return res.status(400).json({ error: 'codsis must be a number' });
      }
      const session = req.query?.session ? String(req.query.session) : undefined;
      const rows = await fetchMenuRows(codsis, session);
      res.json({ codsis, session: session || null, rows, count: rows.length });
    } catch (error: any) {
      console.error('[MenuController] error:', error);
      res.status(500).json({ message: 'Erro ao carregar menu.', error: error?.message });
    }
  }

  // Retorna o menu montado em formato PO-UI (árvore)
  async getMenuTree(req: Req, res: Res) {
    try {
      const codsisParam = req.query?.codsis;
      if (codsisParam === undefined) {
        return res.status(400).json({ error: 'codsis query param is required' });
      }
      const codsis = parseInt(String(codsisParam), 10);
      if (isNaN(codsis)) {
        return res.status(400).json({ error: 'codsis must be a number' });
      }
      const session = req.query?.session ? String(req.query.session) : undefined;
      const items = await getMenu(codsis, session);
      res.json({ codsis, session: session || null, items, count: items.length });
    } catch (error: any) {
      console.error('[MenuController] error:', error);
      res.status(500).json({ message: 'Erro ao carregar menu.', error: error?.message });
    }
  }

  async getSystems(_req: Req, res: Res) {
    try {
      const { fluentQuery } = await import('../lib/fluentDb.js');
      const rows = await fluentQuery('SELECT codsis, descricao, ativo FROM ss001 ORDER BY codsis');
      res.json(rows);
    } catch (error: any) {
      res.status(500).json({ message: 'Erro ao carregar sistemas.', error: error?.message });
    }
  }
}
