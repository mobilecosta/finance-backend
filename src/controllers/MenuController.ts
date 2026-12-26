import { getPrisma } from '../lib/prisma.js';
import { fluentQuery } from '../lib/fluentDb.js';
import { getMenu as fetchMenu } from '../services/menuService.js';

type Req = { params: any; query: any; headers?: any; };
type Res = { status(code: number): Res; json(body: any): void; };

export class MenuController {
  async listBySystem(req: Req, res: Res) {
    const codsis = Number(req.params.codsis ?? req.query.codsis);
    if (!Number.isFinite(codsis)) {
      return res.status(400).json({ message: 'codsis inválido' });
    }
    try {
      const prisma = await getPrisma();
      const rows = await prisma.$queryRawUnsafe(
        `SELECT
            ss001.descricao AS sistema,
            ss002.codsis,
            ss018.obj_id,
            ss018.type_ AS tipo_objeto,
            CASE ss018.type_
                WHEN 'R' THEN ss014.codform
                WHEN 'L' THEN ss036.rotina
                WHEN 'X' THEN ss039.filereport
                ELSE ss018.type_
            END AS codigo,
            CASE ss018.type_
                WHEN 'R' THEN ss014.descricao
                WHEN 'L' THEN ss036.descri
                WHEN 'X' THEN ss039.description
                ELSE 'N/A'
            END AS descricao,
            CASE ss018.type_
                WHEN 'R' THEN 'Formulario'
                WHEN 'L' THEN 'Rotina'
                WHEN 'X' THEN 'Relatorio'
                ELSE 'Outro'
            END AS tipo_item
        FROM ss002
        JOIN ss001 ON ss002.codsis = ss001.codsis
        JOIN ss018 ON ss002.obj_id = ss018.obj_id
        LEFT JOIN ss014 ON ss018.obj_id = ss014.obj_id
        LEFT JOIN ss036 ON ss018.obj_id = ss036.obj_id
        LEFT JOIN ss039 ON ss018.obj_id = ss039.obj_id
        WHERE ss002.codsis = $1
        ORDER BY
            CASE ss018.type_ WHEN 'R' THEN 1 WHEN 'L' THEN 2 WHEN 'X' THEN 3 ELSE 4 END,
            ss014.descricao, ss036.descri, ss039.description`,
        codsis
      );
      res.json({ codsis, items: rows });
    } catch (error) {
      // Se a tabela ss001 (ou demais tabelas de menu) nao existir no banco,
      // retorna lista vazia sem apresentar erro.
      console.warn("Menu listBySystem: tabela ausente ou erro de consulta, retornando lista vazia.", (error as any)?.message || error);
      return res.json({ codsis, items: [] });
    }
  }

  async getMenu(req: Req, res: Res) {
    const codsis = Number(req.params?.codsis ?? req.query?.codsis);
    if (!Number.isFinite(codsis)) {
      return res.status(400).json({ message: 'codsis inválido' });
    }
    const session = req.query?.session ? String(req.query.session) : undefined;
    try {
      const items = await fetchMenu(codsis, session);
      return res.json({ codsis, items });
    } catch (error) {
      console.warn('Menu getMenu: erro de consulta, retornando lista vazia.', (error as any)?.message || error);
      return res.json({ codsis, items: [] });
    }
  }

  async getMenuTree(req: Req, res: Res) {
    const codsis = Number(req.params?.codsis ?? req.query?.codsis);
    if (!Number.isFinite(codsis)) {
      return res.status(400).json({ message: 'codsis inválido' });
    }
    const session = req.query?.session ? String(req.query.session) : undefined;
    try {
      const items = await fetchMenu(codsis, session);
      return res.json({ codsis, items });
    } catch (error) {
      console.warn('Menu getMenuTree: erro de consulta, retornando lista vazia.', (error as any)?.message || error);
      return res.json({ codsis, items: [] });
    }
  }

  async getSystems(req: Req, res: Res) {
    try {
      const rows = await fluentQuery('SELECT codsis, descricao FROM ss001 ORDER BY codsis');
      return res.json(rows);
    } catch (error) {
      try {
        const prisma = await getPrisma();
        const rows = await prisma.$queryRawUnsafe('SELECT codsis, descricao FROM ss001 ORDER BY codsis');
        return res.json(rows);
      } catch (inner) {
        console.warn('Menu getSystems: tabela ausente ou erro de consulta, retornando lista vazia.', (inner as any)?.message || inner);
        return res.json([]);
      }
    }
  }
}