import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import swaggerUi from 'swagger-ui-express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { supabase } from '../src/lib/supabase.js';
import { getPrisma } from '../src/lib/prisma.js';

import financeRoutes from '../src/routes/finance.js';
import authRoutes from '../src/routes/auth.js';
import acbrRoutes from '../src/routes/acbr.js';
import acbrTestRoutes from '../src/routes/acbr-tests.js';
import testRoutes from '../src/routes/tests.js';
import migrationRoutes from '../src/routes/migration.js';
import menuRoutes from '../src/routes/menu.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Migrations are handled during the build step in package.json
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Swagger Documentation
let swaggerDocument: any;
try {
  const swaggerPath = path.resolve(process.cwd(), 'src', 'swagger.json');
  const swaggerPathDist = path.resolve(process.cwd(), 'dist', 'swagger.json');
  
  if (fs.existsSync(swaggerPath)) {
    swaggerDocument = JSON.parse(fs.readFileSync(swaggerPath, 'utf8'));
  } else if (fs.existsSync(swaggerPathDist)) {
    swaggerDocument = JSON.parse(fs.readFileSync(swaggerPathDist, 'utf8'));
  }
} catch (error) {
  console.error('Failed to load swagger.json', error);
}

app.get('/docs', (req: any, res: any) => {
  if (!swaggerDocument) {
    return res.status(503).send(`<html><body style="font-family:sans-serif;padding:40px;background:#1a1a2e;color:#eee"><h1>📄 Swagger Documentation</h1><p>Documentação indisponível — spec não carregado.</p><pre style="background:#16213e;padding:16px;border-radius:8px">Tente: <a href="/health" style="color:#4fc3f7">/health</a></pre></body></html>`);
  }
  const specJson = JSON.stringify(swaggerDocument);
  res.send(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Finance Pro API - Swagger</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.0.0/swagger-ui.min.css">
<style>html{box-sizing:border-box}*,*:before,*:after{box-sizing:inherit}body{margin:0;background:#fafafa}.swagger-ui .topbar{display:none}</style>
</head>
<body>
<div id="swagger-ui"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.0.0/swagger-ui-bundle.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.0.0/swagger-ui-standalone-preset.js"></script>
<script>
window.onload = function() {
  const ui = SwaggerUIBundle({
    spec: ${specJson},
    dom_id: '#swagger-ui',
    deepLinking: true,
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    layout: 'StandaloneLayout',
  });
  window.ui = ui;
};
</script>
</body>
</html>`);
});

app.get('/health', async (req: any, res: any) => {
  if (req.query?.db !== '1' && req.query?.db !== 'true') {
    return res.json({ status: 'ok', message: 'Backend is running' });
  }

  const databaseUrlConfigured = Boolean((process.env.DATABASE_URL || '').trim());
  if (!databaseUrlConfigured) {
    return res.status(503).json({
      status: 'error',
      databaseUrlConfigured: false,
      message: 'DATABASE_URL não configurada no ambiente.',
    });
  }

  try {
    const prisma = await getPrisma();
    await prisma.$queryRaw`SELECT 1`;
    const tables: Record<string, boolean> = {};
    for (const table of ['accounts', 'categories', 'transactions', 'clients', 'app_settings', 'tests']) {
      try {
        const rows = await prisma.$queryRawUnsafe(
          `SELECT to_regclass('public."${table}"') AS exists`
        );
        tables[table] = Boolean(Array.isArray(rows) && rows[0]?.exists);
      } catch {
        tables[table] = false;
      }
    }
    return res.json({
      status: 'ok',
      databaseUrlConfigured: true,
      db: { ok: true, tables },
    });
  } catch (error: any) {
    console.error('[health/db] error:', error);
    return res.status(503).json({
      status: 'error',
      databaseUrlConfigured: true,
      db: {
        ok: false,
        code: error?.code || error?.name || 'UNKNOWN',
        message: String(error?.message || 'Erro desconhecido ao conectar no banco').slice(0, 300),
      },
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/acbr', acbrRoutes);
app.use('/api/acbr-tests', acbrTestRoutes);
app.use('/api/tests', testRoutes);
app.use('/api/migration', migrationRoutes);
app.use('/api/menu', menuRoutes);

app.get('/tests', async (req: any, res: any) => {
  try {
    const prisma = await getPrisma();
    const latestTest = await (prisma as any).test.findFirst({
      orderBy: { createdAt: 'desc' },
    });

    if (latestTest) {
      res.setHeader('Content-Type', 'text/html');
      return res.send(latestTest.reportHtml);
    }
    
    const reportPath = path.resolve(process.cwd(), 'coverage', 'report.html');
    if (fs.existsSync(reportPath)) {
      return res.sendFile(reportPath);
    }
    
    res.status(404).send('Relatório de testes não encontrado no banco ou localmente.');
  } catch (error) {
    console.error('Erro ao buscar relatório de testes:', error);
    res.status(500).send('Erro interno ao buscar relatório.');
  }
});

app.get('/tests/pdf', async (req: any, res: any) => {
  try {
    const prisma = await getPrisma();
    const latestTest = await (prisma as any).test.findFirst({
      orderBy: { createdAt: 'desc' },
    });

    if (latestTest && latestTest.reportPdf) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename=report.pdf');
      return res.send(latestTest.reportPdf);
    }
    res.status(404).send('PDF não encontrado.');
  } catch (error) {
    console.error('Erro na rota /tests/pdf:', error);
    res.status(500).send('Erro interno ao processar o PDF.');
  }
});

app.get('/coverage', async (req: any, res: any) => {
  try {
    const prisma = await getPrisma();
    const latestTest = await (prisma as any).test.findFirst({
      orderBy: { createdAt: 'desc' },
    });
    if (latestTest) {
      res.setHeader('Content-Type', 'text/html');
      return res.send(latestTest.reportHtml);
    }
  } catch (e) {}

  try {
    if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
      const { data: files, error } = await supabase.storage
        .from('coverage-reports')
        .list('', { limit: 1, sortBy: { column: 'created_at', order: 'desc' } });

      if (!error && files && files.length > 0) {
        const { data: { publicUrl } } = supabase.storage
          .from('coverage-reports')
          .getPublicUrl(files[0].name);
        return res.redirect(publicUrl);
      }
    }
  } catch (e) {}

  res.status(404).send('Nenhum relatório de cobertura encontrado.');
});

app.post('/coverage', async (req: any, res: any) => {
  try {
    const { reportHtml, reportPdf } = req.body;

    if (!reportHtml) {
      return res.status(400).json({ message: 'reportHtml é obrigatório' });
    }

    const data: any = {
      reportHtml,
      updatedAt: new Date(),
    };

    if (reportPdf) {
      data.reportPdf = Buffer.from(reportPdf, 'base64');
    }

    const prisma = await getPrisma();
    const saved = await (prisma as any).test.create({ data });

    res.status(201).json({ message: 'Relatório salvo com sucesso', id: saved.id });
  } catch (error) {
    console.error('Erro ao salvar relatório:', error);
    res.status(500).json({ message: 'Erro interno ao salvar relatório' });
  }
});

app.use('/coverage', express.static(path.resolve(process.cwd(), 'coverage', 'lcov-report')));

app.get('/reports', (req: any, res: any) => res.redirect('/tests'));

app.get('/', (req: any, res: any) => {
  res.json({ 
    message: 'Finance Pro API', 
    docs: '/docs', 
    coverage: '/coverage',
    reports: '/reports',
    tests: '/tests',
    tests_pdf: '/tests/pdf',
    health: '/health' 
  });
});

export default app;

if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
  });
}
