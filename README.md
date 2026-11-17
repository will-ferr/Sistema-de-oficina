# Sistema de Gestão para Oficina Mecânica

Sistema web para oficinas de carros e motos: clientes, veículos, ordens de serviço, estoque, financeiro, funcionários e relatórios.

**Stack:** ASP.NET Core (.NET 10) · EF Core · PostgreSQL 17 · React 19 · TypeScript · Vite · Tailwind · shadcn/ui · OpenTelemetry

Arquitetura, decisões, observabilidade e estratégia de testes: [docs/architecture.md](docs/architecture.md).

## Pré-requisitos

- .NET SDK 10
- Node.js 22+
- Docker Desktop (com WSL2 no Windows)

## Executando em desenvolvimento

```bash
# 1. Dependências: PostgreSQL (porta 5433) e painel de observabilidade
docker compose up -d

# 2. API — http://localhost:5080/swagger
dotnet run --project backend/src/Oficina.API

# 3. Frontend — http://localhost:5173
cd frontend
npm install
npm run dev
```

| Serviço | Endereço |
|---|---|
| Frontend | http://localhost:5173 |
| API (Swagger) | http://localhost:5080/swagger |
| Saúde da API | http://localhost:5080/health/ready |
| Logs, traces e métricas | http://localhost:18888 |

## Testes

```bash
# Backend — unitários
dotnet test backend/tests/Oficina.UnitTests

# Backend — integração (sobe um PostgreSQL temporário; precisa do Docker rodando)
dotnet test backend/tests/Oficina.IntegrationTests

# Frontend
cd frontend
npm test               # execução única
npm run test:coverage  # com cobertura
```

## Configuração

Fora do ambiente `Development`, as configurações vêm de variáveis de ambiente. Veja [.env.example](.env.example).

## Status das entregas

- [x] **E0 — Fundação:** solução .NET em camadas, PostgreSQL, tratamento global de erros, observabilidade (Serilog + OpenTelemetry), health checks, testes unitários e de integração, frontend com identidade visual e testes.
- [ ] E1 — Autenticação e permissões
- [ ] E2 — Cadastros base
- [ ] E3 — Estoque
- [ ] E4 — Ordem de Serviço
- [ ] E5 — Financeiro
- [ ] E6 — Dashboard e relatórios
- [ ] E7 — Integração e qualidade (inclui testes E2E com Playwright)
- [ ] E8 — Infraestrutura de produção
