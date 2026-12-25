import { getPrisma } from '../lib/prisma.js';

type Req = { params: any; query: any; body: any; };
type Res = { status(code: number): Res; json(body: any): void; };

function isSafeIdentifier(value: string): boolean {
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(value);
}

export class DynamicFormController {
  async getStructure(req: Req, res: Res) {
    try {
      const prisma = await getPrisma();
      const codform = String(req.params.codform);
      const rows = await prisma.$queryRawUnsafe(
        `SELECT s.codform, s.codtable, s.columnname, s.displaylabel, s.displaygrid,
                s.order_, s.order_grid, s.tabsheet, s.gbx, s.forceinput,
                s.enableinsert, s.enableupdate, s.allowbrowse, s.allowscreen,
                s.default_, s.rotina, s.where_, s.where_ins, s.where_upd,
                t.content_type, t.size, t.precision, t.primarykey, t.allownull,
                t.mask, t.fktable, t.fkfieldkey, t.fklookup
         FROM ss061 s
         LEFT JOIN ss012 t ON t.codtable = s.codtable AND t.columnname = s.columnname
         WHERE s.codform = $1
         ORDER BY s.tabsheet, s.order_`,
        codform
      );
      res.json({ codform, fields: rows });
    } catch (error) {
      console.error('DynamicForm getStructure error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  private async getTableName(codform: string): Promise<string | null> {
    const prisma = await getPrisma();
    const rows: any = await prisma.$queryRawUnsafe(
      `SELECT codtable FROM ss061 WHERE codform = $1 LIMIT 1`, codform
    );
    return rows?.[0]?.codtable ?? null;
  }

  private async getPrimaryKeyColumn(table: string): Promise<string> {
    const prisma = await getPrisma();
    const rows: any = await prisma.$queryRawUnsafe(
      `SELECT column_name FROM information_schema.key_column_usage
       WHERE table_schema='public' AND table_name=$1
       ORDER BY ordinal_position LIMIT 1`, table
    );
    if (rows?.[0]?.column_name) return rows[0].column_name;
    // fallback
    const cols: any = await prisma.$queryRawUnsafe(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position LIMIT 1`, table
    );
    return cols?.[0]?.column_name ?? 'id';
  }

  async listRecords(req: Req, res: Res) {
    try {
      const codform = String(req.params.codform);
      const table = await this.getTableName(codform);
      if (!table || !isSafeIdentifier(table)) {
        return res.status(400).json({ message: 'Invalid form/table' });
      }
      const prisma = await getPrisma();
      const limit = Math.min(Number(req.query.limit) || 50, 200);
      const offset = Number(req.query.offset) || 0;
      const rows = await prisma.$queryRawUnsafe(
        `SELECT * FROM "${table}" ORDER BY 1 LIMIT ${limit} OFFSET ${offset}`
      );
      res.json({ codform, table, data: rows, limit, offset });
    } catch (error) {
      console.error('DynamicForm listRecords error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async createRecord(req: Req, res: Res) {
    try {
      const codform = String(req.params.codform);
      const table = await this.getTableName(codform);
      if (!table || !isSafeIdentifier(table)) {
        return res.status(400).json({ message: 'Invalid form/table' });
      }
      const data = req.body || {};
      const keys = Object.keys(data).filter(isSafeIdentifier);
      if (keys.length === 0) return res.status(400).json({ message: 'No data' });
      const cols = keys.map((k) => `"${k}"`).join(', ');
      const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
      const values = keys.map((k) => data[k]);
      const prisma = await getPrisma();
      await prisma.$executeRawUnsafe(
        `INSERT INTO "${table}" (${cols}) VALUES (${placeholders})`, ...values
      );
      res.status(201).json({ message: 'Created' });
    } catch (error) {
      console.error('DynamicForm createRecord error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async updateRecord(req: Req, res: Res) {
    try {
      const codform = String(req.params.codform);
      const table = await this.getTableName(codform);
      if (!table || !isSafeIdentifier(table)) {
        return res.status(400).json({ message: 'Invalid form/table' });
      }
      const pk = await this.getPrimaryKeyColumn(table);
      if (!isSafeIdentifier(pk)) return res.status(400).json({ message: 'Invalid PK' });
      const id = req.params.id;
      const data = req.body || {};
      const keys = Object.keys(data).filter(isSafeIdentifier).filter((k) => k !== pk);
      if (keys.length === 0) return res.status(400).json({ message: 'No data' });
      const setClause = keys.map((k, i) => `"${k}" = $${i + 1}`).join(', ');
      const values = keys.map((k) => data[k]);
      const prisma = await getPrisma();
      await prisma.$executeRawUnsafe(
        `UPDATE "${table}" SET ${setClause} WHERE "${pk}" = $${keys.length + 1}`,
        ...values, id
      );
      res.json({ message: 'Updated' });
    } catch (error) {
      console.error('DynamicForm updateRecord error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async deleteRecord(req: Req, res: Res) {
    try {
      const codform = String(req.params.codform);
      const table = await this.getTableName(codform);
      if (!table || !isSafeIdentifier(table)) {
        return res.status(400).json({ message: 'Invalid form/table' });
      }
      const pk = await this.getPrimaryKeyColumn(table);
      if (!isSafeIdentifier(pk)) return res.status(400).json({ message: 'Invalid PK' });
      const id = req.params.id;
      const prisma = await getPrisma();
      await prisma.$executeRawUnsafe(
        `DELETE FROM "${table}" WHERE "${pk}" = $1`, id
      );
      res.json({ message: 'Deleted' });
    } catch (error) {
      console.error('DynamicForm deleteRecord error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }
}