# Sistema de Gestão para Oficina Mecânica

Sistema web para oficinas de carros e motos: ordens de serviço, clientes, veículos, estoque, financeiro, funcionários, painel e relatórios.

**Stack:** ASP.NET Core (.NET 10) · EF Core · PostgreSQL 17 · React 19 · TypeScript · Vite · Tailwind · shadcn/ui · OpenTelemetry · Docker

Arquitetura, decisões, observabilidade e estratégia de testes: [docs/architecture.md](docs/architecture.md).

## Módulos

| Módulo | O que faz |
|---|---|
| Ordens de serviço | Abertura, itens, aprovação, execução, entrega, histórico de alterações com autor |
| Orçamento | PDF da OS e link de aprovação pelo cliente no celular, sem login |
| Entrada do veículo | Checklist (combustível, itens, avarias, pertences) e fotos |
| Agenda | Horários de entrada, ocupação dos mecânicos e check-in que abre a OS |
| Revisões | Lembrete de manutenção preventiva pelo intervalo de cada serviço |
| WhatsApp | Mensagens prontas (link wa.me): orçamento, veículo pronto, cobrança, revisão, pedido ao fornecedor |
| Estoque e compras | Produtos, movimentações, custo médio, alerta de estoque baixo e pedido de compra ao fornecedor |
| Financeiro | Contas a receber e a pagar, parcelamento, pagamentos, fluxo de caixa e lucro estimado |
| Cadastros | Clientes, veículos, funcionários (com comissão), fornecedores e catálogo de serviços |
| Painel e relatórios | Indicadores, gráficos e dez relatórios com exportação em PDF e Excel |
| Acesso | Login com JWT, cinco perfis e permissões por operação |

## Executando em desenvolvimento

Pré-requisitos: .NET SDK 10, Node.js 22+ e Docker Desktop.

```bash
# 1. PostgreSQL (porta 5433) e painel de observabilidade
docker compose up -d

# 2. API: http://localhost:5080/swagger
dotnet run --project backend/src/Oficina.API

# 3. Frontend: http://localhost:5173
cd frontend
npm install
npm run dev
```

Acesso inicial em desenvolvimento: `admin@oficina.local` / `Admin@123456`.

| Serviço | Endereço |
|---|---|
| Frontend | http://localhost:5173 |
| API (Swagger) | http://localhost:5080/swagger |
| Saúde da API | http://localhost:5080/health/ready |
| Logs, traces e métricas | http://localhost:18888 |

## Testes

```bash
# Backend: unitários
dotnet test backend/tests/Oficina.UnitTests

# Backend: integração (sobe um PostgreSQL temporário; precisa do Docker)
dotnet test backend/tests/Oficina.IntegrationTests

# Frontend
cd frontend
npm test

# Ponta a ponta, em navegador real, com a stack de produção no ar
npx playwright install chromium
E2E_BASE_URL=http://localhost:8080 E2E_ADMIN_EMAIL=seu@email E2E_ADMIN_PASSWORD=suasenha npm run test:e2e
```

## Produção

```bash
cp .env.example .env   # preencha POSTGRES_PASSWORD, JWT_KEY e o administrador inicial
docker compose -f docker-compose.prod.yml up -d --build
```

O sistema fica em `http://localhost:8080` (porta configurável em `WEB_PORT`). Somente o nginx é exposto; a API e o banco ficam em rede interna.

Antes de usar com dados reais:

- Coloque um proxy com **HTTPS** na frente da porta publicada: o cookie de sessão exige HTTPS.
- Troque a senha do administrador inicial no primeiro acesso.
- Configure **backup** dos volumes `postgres-data` (banco) e `api-storage` (fotos dos veículos).
- Preencha `WORKSHOP_NAME`, `WORKSHOP_PHONE` e demais dados da oficina: eles aparecem nos orçamentos e mensagens.
- Opcional: aponte `OTEL_EXPORTER_OTLP_ENDPOINT` para um coletor OpenTelemetry.
