import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import swaggerUi from 'swagger-ui-express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import financeRoutes from './routes/finance.js';
import authRoutes from './routes/auth.js';
import acbrRoutes from './routes/acbr.js';
import acbrTestRoutes from './routes/acbr-tests.js';
import testRoutes from './routes/tests.js';
import migrationRoutes from './routes/migration.js';
import dynamicFormRoutes from './routes/dynamic-forms.js';
import menuRoutes from './routes/menus.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const { PrismaClient } = await import('@prisma/client') as any;
const prisma = new PrismaClient();

// Função para executar migrações do Prisma (Vercel)
async function runPrismaMigrations() {
  console.log('Executando migrações do Prisma...');
  try {
    execSync('node scripts/vercel-migrate.cjs', { stdio: 'inherit' });
    console.log('Migrações do Prisma executadas com sucesso.');
  } catch (error) {
    console.error('Erro ao executar migrações do Prisma:', error);
  }
}

// Função para executar migrações via PostgREST
async function runPostgrestMigrations() {
  console.log('Executando migrações via PostgREST...');
  try {
    execSync('node scripts/postgrest-migrate.cjs', { stdio: 'inherit' });
    console.log('Migrações via PostgREST executadas com sucesso.');
  } catch (error) {
    console.error('Erro ao executar migrações via PostgREST:', error);
  }
}

const postgrestEnabled =
  process.env.POSTGREST_ENABLED === 'true' ||
  (!!process.env.POSTGREST_URL && !!process.env.POSTGREST_ANON_KEY);

if (process.env.NODE_ENV !== 'test') {
  if (postgrestEnabled) {
    runPostgrestMigrations();
  } else {
    runPrismaMigrations();
  }
}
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



app.get('/docs', (req, res) => {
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
    persistAuthorization: true,
    tryItOutEnabled: true,
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    layout: 'StandaloneLayout',
  });
  window.ui = ui;
};
</script>
</body>
</html>`);
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/acbr', acbrRoutes);
app.use('/api/acbr-tests', acbrTestRoutes);
app.use('/api/tests', testRoutes);
app.use('/api/migration', migrationRoutes);
app.use('/api/dynamic-forms', dynamicFormRoutes);
app.use('/api/menus', menuRoutes);

// Rotas legadas para compatibilidade
app.get('/tests', async (req, res) => {
  try {
    const latestTest = await prisma.test.findFirst({ orderBy: { createdAt: 'desc' } });
    if (latestTest) {
      res.setHeader('Content-Type', 'text/html');
      return res.send(latestTest.reportHtml);
    }
    const reportPath = path.resolve(process.cwd(), 'coverage', 'report.html');
    if (fs.existsSync(reportPath)) return res.sendFile(reportPath);
    res.status(404).send('Relatório não encontrado.');
  } catch (error) {
    res.status(500).send('Erro interno.');
  }
});

app.get('/tests/pdf', async (req, res) => {
  try {
    const latestTest = await prisma.test.findFirst({ orderBy: { createdAt: 'desc' } });
    if (latestTest && latestTest.reportPdf) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename=report.pdf');
      return res.send(latestTest.reportPdf);
    }
    res.status(404).send('PDF não encontrado.');
  } catch (error) {
    res.status(500).send('Erro interno.');
  }
});

app.get('/coverage', (req, res) => res.redirect('/tests'));
app.use('/coverage-static', express.static(path.resolve(process.cwd(), 'coverage', 'lcov-report')));

app.get('/', (req, res) => {
  res.json({ 
    message: 'Finance Pro API', 
    docs: '/docs', 
    api_tests: '/api/tests',
    health: '/health' 
  });
});

export default app;

if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
  });
}
