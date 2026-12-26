import { fluentQuery } from '../lib/fluentDb.js';

export interface PoMenuItem {
  label: string;
  link?: string;
  icon?: string;
  badge?: { value: number; color?: string };
  subItems?: PoMenuItem[];
  codMenu?: number;
  objId?: string;
  codTable?: string | null;
  tabela?: string | null;
  objectType?: string;
  status?: number;
  disabled?: boolean;
  favorite?: boolean;
}

interface MenuQueryRow {
  nivel: number;
  codpai: number | null;
  ordem: number;
  codmenu: number;
  caption: string;
  atalho: string | null;
  obj_id: string | null;
  type_: string | null;
  favorito: number | null;
  tipo: number;
  status: number;
  disabled: number;
  recno: number;
  codtable: string | null;
  tabela: string | null;
}

export async function fetchMenuRows(codsis: number, session?: string): Promise<MenuQueryRow[]> {
  if (session) {
    const sql = `
      SELECT
        a.nivel, a.codpai, a.ordem, a.codmenu, a.caption, a.atalho,
        a.obj_id, b.type_, b.favorito, a.tipo, a.status, a.disabled, a.recno,
        COALESCE(f.codtable, r.codtable, rp.codtable) AS codtable,
        COALESCE(ft.descricao, rt.descricao, rpt.descricao) AS tabela
      FROM ss017 a
      JOIN ss0050000000 b ON b.ss017_recno = a.recno
      LEFT JOIN ss018 o ON o.obj_id = a.obj_id
      LEFT JOIN ss014 f ON f.obj_id = o.obj_id
      LEFT JOIN ss036 r ON r.obj_id = o.obj_id
      LEFT JOIN ss039 rp ON rp.obj_id = o.obj_id
      LEFT JOIN ss009 ft ON ft.codtable = f.codtable
      LEFT JOIN ss009 rt ON rt.codtable = r.codtable
      LEFT JOIN ss009 rpt ON rpt.codtable = rp.codtable
      WHERE a.codsis = $1
        AND b.session = $2
      ORDER BY a.nivel, a.codpai, a.ordem, a.codmenu
    `;
    return fluentQuery<MenuQueryRow>(sql, [codsis, session]);
  }

  const sql = `
    SELECT
      a.nivel, a.codpai, a.ordem, a.codmenu, a.caption, a.atalho,
      a.obj_id, o.type_ AS type_, 0::int AS favorito,
      a.tipo, a.status, a.disabled, a.recno,
      COALESCE(f.codtable, r.codtable, rp.codtable) AS codtable,
      COALESCE(ft.descricao, rt.descricao, rpt.descricao) AS tabela
    FROM ss017 a
    LEFT JOIN ss018 o ON o.obj_id = a.obj_id
    LEFT JOIN ss014 f ON f.obj_id = o.obj_id
    LEFT JOIN ss036 r ON r.obj_id = o.obj_id
    LEFT JOIN ss039 rp ON rp.obj_id = o.obj_id
    LEFT JOIN ss009 ft ON ft.codtable = f.codtable
    LEFT JOIN ss009 rt ON rt.codtable = r.codtable
    LEFT JOIN ss009 rpt ON rpt.codtable = rp.codtable
    WHERE a.codsis = $1
    ORDER BY a.nivel, a.codpai, a.ordem, a.codmenu
  `;
  return fluentQuery<MenuQueryRow>(sql, [codsis]);
}

export function buildMenuTree(rows: MenuQueryRow[]): PoMenuItem[] {
  const byParent = new Map<number | null, MenuQueryRow[]>();
  for (const row of rows) {
    const key = row.codpai ?? null;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(row);
  }

  const build = (parentKey: number | null): PoMenuItem[] => {
    const children = (byParent.get(parentKey) || [])
      .slice()
      .sort((a, b) => (a.ordem - b.ordem) || (a.codmenu - b.codmenu));

    const result: PoMenuItem[] = [];
    for (const row of children) {
      if (row.disabled === 1) continue;

      if (row.tipo === 2) {
        result.push({ label: row.caption || '---' });
        continue;
      }

      const item: PoMenuItem = {
        label: row.caption,
        codMenu: row.codmenu,
        objId: row.obj_id || undefined,
        objectType: row.type_ || undefined,
        codTable: row.codtable || undefined,
        tabela: row.tabela || undefined,
        status: row.status,
        disabled: row.disabled === 1,
        favorite: row.favorito === 1,
      };

      if (row.obj_id) {
        if (row.type_ === 'R') {
          item.link = `/form/${row.obj_id}`;
          item.icon = 'po-icon-document';
        } else if (row.type_ === 'L') {
          item.link = `/routine/${row.obj_id}`;
          item.icon = 'po-icon-settings';
        } else if (row.type_ === 'X') {
          item.link = `/report/${row.obj_id}`;
          item.icon = 'po-icon-chart';
        }
      }

      if (row.favorito === 1) {
        item.badge = { value: 1, color: 'color-07' };
      }

      if (row.status === 1) {
        item.label = `${item.label} (Em Desenvolvimento)`;
      }

      const sub = build(row.codmenu);
      if (sub.length > 0) {
        item.subItems = sub;
      }

      result.push(item);
    }
    return result;
  };

  if (byParent.has(null)) {
    return build(null);
  }
  return build(0 as any);
}

export async function getMenu(codsis: number, session?: string): Promise<PoMenuItem[]> {
  const rows = await fetchMenuRows(codsis, session);
  return buildMenuTree(rows);
}
