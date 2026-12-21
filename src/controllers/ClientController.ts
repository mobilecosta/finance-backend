import { getPrisma } from '../lib/prisma.js';
import { parsePagination, paginatedResponse } from '../lib/pagination.js';

type Res = {
  status(code: number): Res;
  json(body: any): void;
  setHeader(name: string, value: string): void;
};

type Req = {
  headers: { authorization?: string };
  body?: any;
  query: any;
  params: any;
  user?: any;
};

interface IbgeItem {
  codigo: string;
  nome: string;
  uf: string;
  label: string;
}

const FALLBACK_IBGE: IbgeItem[] = [
  { codigo: '3550308', nome: 'São Paulo', uf: 'SP', label: '3550308 - São Paulo/SP' },
  { codigo: '3543303', nome: 'Ribeirão Pires', uf: 'SP', label: '3543303 - Ribeirão Pires/SP' },
  { codigo: '3543402', nome: 'Ribeirão Preto', uf: 'SP', label: '3543402 - Ribeirão Preto/SP' },
  { codigo: '3509502', nome: 'Campinas', uf: 'SP', label: '3509502 - Campinas/SP' },
  { codigo: '3548708', nome: 'São Bernardo do Campo', uf: 'SP', label: '3548708 - São Bernardo do Campo/SP' },
  { codigo: '3547809', nome: 'Santo André', uf: 'SP', label: '3547809 - Santo André/SP' },
  { codigo: '3304557', nome: 'Rio de Janeiro', uf: 'RJ', label: '3304557 - Rio de Janeiro/RJ' },
  { codigo: '3106200', nome: 'Belo Horizonte', uf: 'MG', label: '3106200 - Belo Horizonte/MG' },
  { codigo: '4106902', nome: 'Curitiba', uf: 'PR', label: '4106902 - Curitiba/PR' },
  { codigo: '4314902', nome: 'Porto Alegre', uf: 'RS', label: '4314902 - Porto Alegre/RS' },
  { codigo: '4205407', nome: 'Florianópolis', uf: 'SC', label: '4205407 - Florianópolis/SC' },
  { codigo: '5300108', nome: 'Brasília', uf: 'DF', label: '5300108 - Brasília/DF' },
  { codigo: '2927408', nome: 'Salvador', uf: 'BA', label: '2927408 - Salvador/BA' },
  { codigo: '2304400', nome: 'Fortaleza', uf: 'CE', label: '2304400 - Fortaleza/CE' },
  { codigo: '2611606', nome: 'Recife', uf: 'PE', label: '2611606 - Recife/PE' },
  { codigo: '5208707', nome: 'Goiânia', uf: 'GO', label: '5208707 - Goiânia/GO' },
  { codigo: '1302603', nome: 'Manaus', uf: 'AM', label: '1302603 - Manaus/AM' },
  { codigo: '1501402', nome: 'Belém', uf: 'PA', label: '1501402 - Belém/PA' },
];

const CTRIBNAC_CATALOG = [
  { codigo: '010101', descricao: 'Análise e desenvolvimento de sistemas' },
  { codigo: '010201', descricao: 'Programação' },
  { codigo: '010301', descricao: 'Processamento, armazenamento ou hospedagem de dados, textos, imagens, vídeos, páginas eletrônicas, aplicativos e sistemas de informação' },
  { codigo: '010401', descricao: 'Elaboração de programas de computadores, inclusive de jogos eletrônicos' },
  { codigo: '010501', descricao: 'Licenciamento ou cessão de direito de uso de programas de computação' },
  { codigo: '010601', descricao: 'Assessoria e consultoria em informática' },
  { codigo: '010701', descricao: 'Suporte técnico em informática, inclusive instalação, configuração e manutenção de programas de computação e bancos de dados' },
  { codigo: '010801', descricao: 'Planejamento, confecção, manutenção e atualização de páginas eletrônicas' },
  { codigo: '010901', descricao: 'Disponibilização, sem cessão definitiva, de conteúdos de áudio, vídeo, imagem e texto por meio da internet' },
  { codigo: '020101', descricao: 'Serviços de pesquisas e desenvolvimento de qualquer natureza' },
  { codigo: '040101', descricao: 'Medicina e biomedicina' },
  { codigo: '040301', descricao: 'Hospitais, clínicas, laboratórios, sanatórios, manicômios, casas de saúde, prontos-socorros, ambulatórios e congêneres' },
  { codigo: '070101', descricao: 'Engenharia, agronomia, agrimensura, arquitetura, geologia, urbanismo, paisagismo e congêneres' },
  { codigo: '070201', descricao: 'Execução, por administração, empreitada ou subempreitada, de obras de construção civil, hidráulica ou elétrica' },
  { codigo: '080201', descricao: 'Instrução, treinamento, orientação pedagógica e educacional, avaliação de conhecimentos de qualquer natureza' },
  { codigo: '100501', descricao: 'Agenciamento, corretagem ou intermediação de bens móveis ou imóveis' },
  { codigo: '100901', descricao: 'Representação de qualquer natureza, inclusive comercial' },
  { codigo: '140101', descricao: 'Lubrificação, limpeza, lustração, revisão, carga e recarga, conserto, restauração, blindagem, manutenção e conservação de máquinas, veículos, aparelhos, equipamentos' },
  { codigo: '140201', descricao: 'Assistência técnica' },
  { codigo: '170101', descricao: 'Assessoria ou consultoria de qualquer natureza, não contida em outros itens desta lista' },
  { codigo: '170201', descricao: 'Datilografia, digitação, estenografia, expediente, secretaria em geral, resposta audível, redação, edição, interpretação, revisão, tradução, apoio e infraestrutura administrativa' },
  { codigo: '170301', descricao: 'Planejamento, coordenação, programação ou organização técnica, financeira ou administrativa' },
  { codigo: '170501', descricao: 'Fornecimento de mão-de-obra, mesmo em caráter temporário' },
  { codigo: '170601', descricao: 'Propaganda e publicidade, inclusive promoção de vendas, planejamento de campanhas ou sistemas de publicidade' },
  { codigo: '171401', descricao: 'Advocacia' },
  { codigo: '171901', descricao: 'Contabilidade, inclusive serviços técnicos e auxiliares' },
  { codigo: '172001', descricao: 'Consultoria e assessoria econômica ou financeira' },
  { codigo: '230101', descricao: 'Serviços de programação e comunicação visual, desenho industrial e congêneres' },
  { codigo: '250101', descricao: 'Funerais e serviços correlatos' },
  { codigo: '400101', descricao: 'Obras de arte sob encomenda' },
];

const PADRAO_ITEM_LISTA_SERVICO_CODES: string[] = [
  '01.01', '01.02', '01.03', '01.04', '01.05', '01.06', '01.07', '01.08', '01.09',
  '02.01',
  '03.02', '03.03', '03.04', '03.05',
  '04.01', '04.02', '04.03', '04.04', '04.05', '04.06', '04.07', '04.08', '04.09', '04.10', '04.11', '04.12', '04.13', '04.14', '04.15', '04.16', '04.17', '04.18', '04.19', '04.20', '04.21', '04.22', '04.23',
  '05.01', '05.02', '05.03', '05.04', '05.05', '05.06', '05.07', '05.08', '05.09',
  '06.01', '06.02', '06.03', '06.04', '06.05', '06.06',
  '07.01', '07.02', '07.03', '07.04', '07.05', '07.06', '07.07', '07.08', '07.09', '07.10', '07.11', '07.12', '07.13', '07.16', '07.17', '07.18', '07.19', '07.20', '07.21', '07.22',
  '08.01', '08.02',
  '09.01', '09.02', '09.03',
  '10.01', '10.02', '10.03', '10.04', '10.05', '10.06', '10.07', '10.08', '10.09', '10.10',
  '11.01', '11.02', '11.03', '11.04', '11.05',
  '12.01', '12.02', '12.03', '12.04', '12.05', '12.06', '12.07', '12.08', '12.09', '12.10', '12.11', '12.12', '12.13', '12.14', '12.15', '12.16', '12.17',
  '13.02', '13.03', '13.04', '13.05',
  '14.01', '14.02', '14.03', '14.04', '14.05', '14.06', '14.07', '14.08', '14.09', '14.10', '14.11', '14.12', '14.13', '14.14',
  '15.01', '15.02', '15.03', '15.04', '15.05', '15.06', '15.07', '15.08', '15.09', '15.10', '15.11', '15.12', '15.13', '15.14', '15.15', '15.16', '15.17', '15.18',
  '16.01', '16.02',
  '17.01', '17.02', '17.03', '17.04', '17.05', '17.06', '17.08', '17.09', '17.10', '17.11', '17.12', '17.13', '17.14', '17.15', '17.16', '17.17', '17.18', '17.19', '17.20', '17.21', '17.22', '17.23', '17.24', '17.25',
  '18.01',
  '19.01',
  '20.01', '20.02', '20.03',
  '21.01',
  '22.01',
  '23.01',
  '24.01',
  '25.01', '25.02', '25.03', '25.04', '25.05',
  '26.01',
  '27.01',
  '28.01',
  '29.01',
  '30.01',
  '31.01',
  '32.01',
  '33.01',
  '34.01',
  '35.01',
  '36.01',
  '37.01',
  '38.01',
  '39.01',
  '40.01',
];

const PADRAO_DESC_BY_CODE = new Map<string, string>(
  CTRIBNAC_CATALOG.map((item) => [
    `${item.codigo.slice(0, 2)}.${item.codigo.slice(2, 4)}`,
    item.descricao,
  ])
);

const PADRAO_CTRIBNAC_CATALOG: Array<{ codigo: string; descricao: string }> =
  PADRAO_ITEM_LISTA_SERVICO_CODES.map((codigo) => ({
    codigo,
    descricao: PADRAO_DESC_BY_CODE.get(codigo) || `Item ${codigo} da Lista de Serviços (LC 116/2003)`,
  }));

const NBS_CATALOG = [
  { codigo: '101010000', descricao: 'Serviços de construção de edificações residenciais e não residenciais / Serviços gerais (Padrão)' },
  { codigo: '115011000', descricao: 'Serviços de consultoria em tecnologia da informação (TI)' },
  { codigo: '115012000', descricao: 'Serviços de segurança em tecnologia da informação (TI)' },
  { codigo: '115013000', descricao: 'Serviços de suporte em tecnologia da informação (TI)' },
  { codigo: '115021000', descricao: 'Serviços de projeto, desenvolvimento e instalação de aplicativos e programas não personalizados' },
  { codigo: '115022000', descricao: 'Serviços de projeto e desenvolvimento de aplicativos e programas personalizados' },
  { codigo: '115023000', descricao: 'Serviços de projeto e desenvolvimento de estruturas e conteúdo de páginas eletrônicas' },
  { codigo: '115024000', descricao: 'Serviços de projeto e desenvolvimento de bancos de dados' },
  { codigo: '115025000', descricao: 'Serviços de integração de sistemas em tecnologia da informação (TI)' },
  { codigo: '115030000', descricao: 'Serviços de hospedagem de sítios na rede mundial de computadores (web hosting)' },
  { codigo: '115040000', descricao: 'Serviços de hospedagem de aplicativos e programas' },
  { codigo: '115061000', descricao: 'Serviços de gerenciamento de redes' },
  { codigo: '115062000', descricao: 'Serviços de gerenciamento de sistemas computacionais' },
  { codigo: '115070000', descricao: 'Serviços de manutenção de aplicativos e programas' },
  { codigo: '111032100', descricao: 'Licenciamento de direitos de uso de programas de computador (software)' },
  { codigo: '114011000', descricao: 'Serviços jurídicos de consultoria e representação' },
  { codigo: '114021000', descricao: 'Serviços de auditoria financeira e contábil' },
  { codigo: '114022000', descricao: 'Serviços de contabilidade e escrituração mercantil' },
  { codigo: '114023000', descricao: 'Serviços de consultoria tributária e fiscal' },
  { codigo: '114031000', descricao: 'Serviços de consultoria em gestão estratégica' },
  { codigo: '114032000', descricao: 'Serviços de consultoria em gestão financeira' },
  { codigo: '114033000', descricao: 'Serviços de consultoria em gestão de recursos humanos' },
  { codigo: '114034000', descricao: 'Serviços de consultoria em gestão de marketing' },
  { codigo: '114041000', descricao: 'Serviços de engenharia consultiva' },
  { codigo: '114061000', descricao: 'Serviços de publicidade e propaganda' },
  { codigo: '114091000', descricao: 'Serviços de design gráfico e comunicação visual' },
  { codigo: '122051000', descricao: 'Serviços de treinamento e desenvolvimento profissional' },
];

let ibgeCache: IbgeItem[] | null = null;

async function getIbgeList(): Promise<IbgeItem[]> {
  if (ibgeCache) return ibgeCache;
  try {
    const res = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome');
    if (res.ok) {
      const raw = (await res.json()) as any[];
      if (Array.isArray(raw) && raw.length > 0) {
        ibgeCache = raw.map((m) => {
          const codigo = String(m.id);
          const nome = String(m.nome || '');
          const uf = String(m?.microrregiao?.mesorregiao?.UF?.sigla || m?.['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla || '');
          return { codigo, nome, uf, label: `${codigo} - ${nome}${uf ? '/' + uf : ''}` };
        });
        return ibgeCache;
      }
    }
  } catch {
    // fallback below
  }
  return FALLBACK_IBGE;
}

function normalizeText(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export class ClientController {
  async getClients(req: Req, res: Res) {
    const userId = String(req.user.id);
    const { pageSize, skip } = parsePagination(req.query);
    const search = String(req.query.search || req.query.filter || '').trim();

    try {
      const prisma = await getPrisma();
      const where: any = { userId };
      if (search) {
        where.OR = [
          { cpfCnpj: { contains: search, mode: 'insensitive' } },
          { nomeRazaoSocial: { contains: search, mode: 'insensitive' } },
          { nomeFantasia: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ];
      }

      const [rows, total] = await Promise.all([
        prisma.client.findMany({
          where,
          orderBy: { nomeRazaoSocial: 'asc' },
          skip,
          take: pageSize,
        }),
        prisma.client.count({ where }),
      ]);

      res.json(paginatedResponse(rows, total, pageSize, skip));
    } catch (error) {
      console.error('getClients error:', error);
      res.status(500).json({ message: 'Erro ao listar clientes' });
    }
  }

  async getClient(req: Req, res: Res) {
    const userId = String(req.user.id);
    const id = Number(req.params.id);

    try {
      const prisma = await getPrisma();
      const client = await prisma.client.findFirst({ where: { id, userId } });
      if (!client) return res.status(404).json({ message: 'Cliente não encontrado' });
      res.json(client);
    } catch (error) {
      console.error('getClient error:', error);
      res.status(500).json({ message: 'Erro ao consultar cliente' });
    }
  }

  async createClient(req: Req, res: Res) {
    const userId = String(req.user.id);
    const b = req.body || {};

    const cpfCnpj = String(b.cpfCnpj || b.cpf_cnpj || '').replace(/\D/g, '');
    const nomeRazaoSocial = String(b.nomeRazaoSocial || b.nome_razao_social || '').trim();

    if (!cpfCnpj || !nomeRazaoSocial) {
      return res.status(400).json({ message: 'CPF/CNPJ e Razão Social/Nome são obrigatórios' });
    }

    try {
      const prisma = await getPrisma();
      const end = b.endereco || {};
      const client = await prisma.client.create({
        data: {
          userId,
          tenantId: 1,
          cpfCnpj,
          nomeRazaoSocial,
          nomeFantasia: b.nomeFantasia ?? b.nome_fantasia ?? null,
          inscricaoEstadual: b.inscricaoEstadual ?? b.inscricao_estadual ?? null,
          inscricaoMunicipal: b.inscricaoMunicipal ?? b.inscricao_municipal ?? null,
          fone: b.fone ?? null,
          email: b.email ?? null,
          logradouro: b.logradouro ?? end.logradouro ?? null,
          numero: b.numero ?? end.numero ?? null,
          complemento: b.complemento ?? end.complemento ?? null,
          bairro: b.bairro ?? end.bairro ?? null,
          codigoMunicipio: b.codigoMunicipio ?? end.codigo_municipio ?? null,
          cidade: b.cidade ?? end.cidade ?? null,
          uf: b.uf ?? end.uf ?? null,
          cep: b.cep ?? end.cep ?? null,
          codigoPais: b.codigoPais ?? end.codigo_pais ?? '1058',
          pais: b.pais ?? end.pais ?? 'Brasil',
        },
      });
      res.status(201).json(client);
    } catch (error) {
      console.error('createClient error:', error);
      res.status(500).json({ message: 'Erro ao cadastrar cliente' });
    }
  }

  async updateClient(req: Req, res: Res) {
    const userId = String(req.user.id);
    const id = Number(req.params.id);
    const b = req.body || {};

    try {
      const prisma = await getPrisma();
      const existing = await prisma.client.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ message: 'Cliente não encontrado' });

      const end = b.endereco || {};
      const cpfCnpj = b.cpfCnpj || b.cpf_cnpj ? String(b.cpfCnpj || b.cpf_cnpj).replace(/\D/g, '') : existing.cpfCnpj;
      const updated = await prisma.client.update({
        where: { id },
        data: {
          cpfCnpj,
          nomeRazaoSocial: b.nomeRazaoSocial ?? b.nome_razao_social ?? existing.nomeRazaoSocial,
          nomeFantasia: b.nomeFantasia ?? b.nome_fantasia ?? existing.nomeFantasia,
          inscricaoEstadual: b.inscricaoEstadual ?? b.inscricao_estadual ?? existing.inscricaoEstadual,
          inscricaoMunicipal: b.inscricaoMunicipal ?? b.inscricao_municipal ?? existing.inscricaoMunicipal,
          fone: b.fone ?? existing.fone,
          email: b.email ?? existing.email,
          logradouro: b.logradouro ?? end.logradouro ?? existing.logradouro,
          numero: b.numero ?? end.numero ?? existing.numero,
          complemento: b.complemento ?? end.complemento ?? existing.complemento,
          bairro: b.bairro ?? end.bairro ?? existing.bairro,
          codigoMunicipio: b.codigoMunicipio ?? end.codigo_municipio ?? existing.codigoMunicipio,
          cidade: b.cidade ?? end.cidade ?? existing.cidade,
          uf: b.uf ?? end.uf ?? existing.uf,
          cep: b.cep ?? end.cep ?? existing.cep,
          codigoPais: b.codigoPais ?? end.codigo_pais ?? existing.codigoPais,
          pais: b.pais ?? end.pais ?? existing.pais,
          isActive: b.isActive ?? existing.isActive,
        },
      });
      res.json(updated);
    } catch (error) {
      console.error('updateClient error:', error);
      res.status(500).json({ message: 'Erro ao atualizar cliente' });
    }
  }

  async deleteClient(req: Req, res: Res) {
    const userId = String(req.user.id);
    const id = Number(req.params.id);

    try {
      const prisma = await getPrisma();
      const existing = await prisma.client.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ message: 'Cliente não encontrado' });
      await prisma.client.delete({ where: { id } });
      res.json({ message: 'Cliente removido com sucesso' });
    } catch (error) {
      console.error('deleteClient error:', error);
      res.status(500).json({ message: 'Erro ao remover cliente' });
    }
  }

  async lookupIbge(req: Req, res: Res) {
    const search = normalizeText(String(req.query.search || req.query.filter || ''));
    const { page, pageSize } = parsePagination(req.query);
    try {
      const all = await getIbgeList();
      const filtered = search
        ? all.filter(
            (m) =>
              m.codigo.includes(search) ||
              normalizeText(m.nome).includes(search) ||
              normalizeText(m.uf) === search ||
              normalizeText(m.label).includes(search)
          )
        : all;
      const start = (page - 1) * pageSize;
      const slice = filtered.slice(start, start + pageSize);
      res.json({ items: slice, hasNext: start + pageSize < filtered.length });
    } catch (error) {
      console.error('lookupIbge error:', error);
      res.status(500).json({ message: 'Erro ao consultar municípios IBGE' });
    }
  }

  async lookupCTribNac(req: Req, res: Res) {
    const search = normalizeText(String(req.query.search || req.query.filter || ''));
    const provedor = String(req.query.provedor || 'nacional').toLowerCase();
    const { page, pageSize } = parsePagination(req.query);

    let items: Array<{ codigo: string; descricao: string }> =
      provedor === 'padrao' ? PADRAO_CTRIBNAC_CATALOG : CTRIBNAC_CATALOG;

    if (provedor !== 'padrao') {
      try {
        const prisma = await getPrisma();
        const dbRows: any[] = await prisma.$queryRawUnsafe('SELECT * FROM "nfse_ctribnac" LIMIT 500');
        if (Array.isArray(dbRows) && dbRows.length > 0) {
          items = dbRows
            .map((r) => ({
              codigo: String(r.codigo ?? r.ctribnac ?? r.code ?? r.id ?? '').trim(),
              descricao: String(r.descricao ?? r.description ?? r.nome ?? '').trim(),
            }))
            .filter((r) => r.codigo);
        }
      } catch {
        // Fallback to built-in catalog when table does not exist
      }
    }

    const filtered = search
      ? items.filter(
          (i) =>
            normalizeText(i.codigo).includes(search) ||
            normalizeText(i.descricao).includes(search)
        )
      : items;
    const start = (page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);
    res.json({ items: slice, hasNext: start + pageSize < filtered.length });
  }

  async lookupNbs(req: Req, res: Res) {
    const search = normalizeText(String(req.query.search || req.query.filter || ''));
    const { page, pageSize } = parsePagination(req.query);

    const filtered = search
      ? NBS_CATALOG.filter(
          (i) =>
            normalizeText(i.codigo).includes(search) ||
            normalizeText(i.descricao).includes(search)
        )
      : NBS_CATALOG;
    const start = (page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);
    res.json({ items: slice, hasNext: start + pageSize < filtered.length });
  }

  async lookupCnpj(req: Req, res: Res) {
    const digits = String(req.params.cnpj || '').replace(/\D/g, '');
    if (digits.length !== 14) {
      return res.status(400).json({ message: 'Informe um CNPJ válido com 14 dígitos.' });
    }

    try {
      const response = await fetch(`https://receitaws.com.br/v1/cnpj/${digits}`, {
        headers: { Accept: 'application/json' },
      });

      if (response.status === 429) {
        return res.status(429).json({
          message: 'Limite de consultas da ReceitaWS atingido. Aguarde alguns segundos e tente novamente.',
        });
      }

      if (!response.ok) {
        return res.status(response.status).json({
          message: `Erro ao consultar CNPJ na ReceitaWS (HTTP ${response.status}).`,
        });
      }

      const data: any = await response.json();
      if (data?.status === 'ERROR') {
        return res.status(404).json({ message: data.message || 'CNPJ não encontrado na ReceitaWS.' });
      }

      const cidade = String(data.municipio || '').trim();
      const uf = String(data.uf || '').trim().toUpperCase();
      let codigoMunicipio = '';
      if (cidade && uf) {
        try {
          const ibgeList = await getIbgeList();
          const normCidade = normalizeText(cidade);
          const match = ibgeList.find(
            (m) => normalizeText(m.nome) === normCidade && m.uf.toUpperCase() === uf
          );
          if (match) codigoMunicipio = match.codigo;
        } catch {
          // ignore IBGE match failure
        }
      }

      res.json({
        cpf_cnpj: digits,
        nome_razao_social: String(data.nome || '').trim(),
        nome_fantasia: String(data.fantasia || '').trim(),
        inscricao_estadual: '',
        inscricao_municipal: '',
        email: String(data.email || '').trim(),
        fone: String(data.telefone || '').trim(),
        logradouro: String(data.logradouro || '').trim(),
        numero: String(data.numero || '').trim(),
        complemento: String(data.complemento || '').trim(),
        bairro: String(data.bairro || '').trim(),
        codigo_municipio: codigoMunicipio,
        cidade,
        uf,
        cep: String(data.cep || '').replace(/\D/g, ''),
      });
    } catch (error) {
      console.error('lookupCnpj error:', error);
      res.status(502).json({ message: 'Erro ao consultar CNPJ na API ReceitaWS.' });
    }
  }
}
