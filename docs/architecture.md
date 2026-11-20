# Arquitetura — Sistema de Gestão para Oficina Mecânica

## Visão geral

Monólito modular com Clean Architecture em 4 projetos:

| Projeto | Responsabilidade | Depende de |
|---|---|---|
| `Oficina.Domain` | Entidades, regras de negócio, máquina de status da OS | — |
| `Oficina.Application` | Casos de uso (serviços por módulo), DTOs, validações (FluentValidation) | Domain |
| `Oficina.Infrastructure` | EF Core + PostgreSQL, Identity, JWT, exportação PDF/Excel | Application |
| `Oficina.API` | Controllers, autenticação, middlewares, observabilidade | Infrastructure |

Frontend separado: React 19 + TypeScript + Vite + Tailwind v4 + shadcn/ui + TanStack Query.

## Registro de decisões (ADRs resumidos)

| # | Decisão | Motivo |
|---|---|---|
| 001 | Monólito modular, não microsserviços | Transações cruzam módulos (OS → estoque → financeiro); um deploy só. |
| 002 | Sem repositório genérico; `IAppDbContext` | EF Core já é unidade de trabalho + repositório. |
| 003 | Sem MediatR; um serviço de aplicação por módulo | Mais simples de ler e depurar. |
| 004 | Ids UUID v7 + número sequencial legível na OS | Bom para índices; não expõe volume de registros. |
| 005 | .NET 10 (LTS), não .NET 11 (STS) | Suporte longo. Pacotes Microsoft fixados na linha 10.0.x. |
| 006 | Baixa de estoque quando a peça é marcada como aplicada; verificação de disponibilidade na aprovação | Fiel à realidade da oficina; evita vender a mesma peça duas vezes. |
| 007 | Alterar itens de OS aprovada que aumentam o valor volta a OS para "Aguardando aprovação" | O cliente aprova o adicional. |
| 008 | Contas a receber geradas no faturamento (conclusão/entrega) | O valor "aprovado" vem do status da OS. |
| 009 | Refresh token em cookie httpOnly; access token só em memória | Reduz impacto de XSS. |
| 010 | Entidade de catálogo se chama `ServiceOffering` | Evita conflito com o sufixo `*Service` da camada Application. |
| 011 | Entregas em fatias verticais (backend + tela por módulo) | Feedback mais cedo sobre a modelagem. |
| 012 | Uma oficina por instalação (não multi-tenant) | Escopo atual; multi-tenant mudaria o modelo inteiro. |
| 013 | PostgreSQL de desenvolvimento na porta 5433 | Evita conflito com PostgreSQL instalado localmente na 5432. |
| 014 | A camada Application usa o provider do PostgreSQL | O banco é uma escolha fixa do projeto; permite buscas com `ILIKE` sem criar abstração. |
| 015 | Custo médio ponderado no estoque | O lucro estimado usa o custo copiado para o item da OS no momento da inclusão. |
| 016 | Compra para estoque não entra como despesa no lucro | O custo da peça é contado quando ela é usada na OS, evitando contar duas vezes. |
| 017 | CPF completo só para quem gerencia o cadastro | Minimização de dados pessoais (LGPD); os demais perfis veem o documento mascarado. |
| 018 | WhatsApp por link `wa.me`, não pela API da Meta | Gratuito e sem cadastro; o atendente confirma o envio. As mensagens ficam em um só módulo para trocar por API depois. |
| 019 | Link de aprovação do orçamento com token aleatório, guardado só como hash | O link é a credencial do cliente: expira em 7 dias, um novo invalida o anterior e não aceita aprovação se o valor mudou após o envio. |
| 020 | Exclusion constraint do PostgreSQL na agenda | Garante no banco que o mesmo mecânico não tenha horários sobrepostos, mesmo com agendamentos simultâneos. |
| 021 | Fotos em disco (volume Docker) atrás de uma interface `IFileStorage` | Simples para uma oficina; dá para trocar por armazenamento de objetos sem mexer nas regras. O tipo é detectado pelo conteúdo do arquivo. |
| 022 | Nota fiscal fora do escopo atual | Exige contrato com emissor, certificado digital A1 e cadastro na prefeitura. |

## Erros

Toda exceção é convertida em **ProblemDetails (RFC 7807)** por `GlobalExceptionHandler`, com `code` e `traceId`:

| Exceção | HTTP | Uso |
|---|---|---|
| `ValidationException` (FluentValidation) | 400 | Campos inválidos (`errors` por campo, em camelCase) |
| `NotFoundException` | 404 | Registro inexistente |
| `ConflictException` / `DbUpdateConcurrencyException` | 409 | Duplicidade / alteração concorrente |
| `DomainException` | 422 | Regra de negócio violada (ex.: estoque insuficiente) |
| qualquer outra | 500 | Mensagem genérica; detalhes só no log |

## Observabilidade

Três sinais, todos em **OpenTelemetry** e exportados via OTLP quando `OTEL_EXPORTER_OTLP_ENDPOINT` está definido:

| Sinal | Ferramenta | O que é coletado |
|---|---|---|
| Logs | Serilog (estruturado) | Requisições, erros, operações de negócio. JSON compacto em produção; texto legível em desenvolvimento. Sempre com `TraceId`. |
| Traces | OpenTelemetry | Requisições HTTP, chamadas HTTP de saída, **comandos SQL (Npgsql)** e spans próprios (`ActivitySource "Oficina"`). Health checks são filtrados. |
| Métricas | OpenTelemetry | ASP.NET Core (latência, taxa de erro), runtime .NET (GC, threads), Npgsql (pool de conexões) e métricas de negócio (`Meter "Oficina"`: OS abertas, baixas de estoque, recebimentos — adicionadas em cada módulo). |

Correlação ponta a ponta: toda resposta traz o header **`X-Trace-Id`**; o frontend mostra esse código nas telas de erro. Com ele se encontra o trace e os logs exatos da requisição.

Saúde da aplicação:
- `GET /health/live` — processo no ar (sem verificar dependências).
- `GET /health/ready` — banco acessível; retorna 503 com o detalhe quando não está.

Em desenvolvimento o `docker-compose.yml` sobe o **Aspire Dashboard** (http://localhost:18888), que recebe e exibe logs, traces e métricas. Em produção basta apontar `OTEL_EXPORTER_OTLP_ENDPOINT` para qualquer coletor OTLP (Grafana LGTM, Jaeger, Datadog etc.).

Dados pessoais (CPF, telefone, e-mail) **não** devem ser registrados em logs nem em atributos de traces.

## Estratégia de testes

| Camada | Ferramentas | O que cobre |
|---|---|---|
| Unitários (backend) | xUnit + Shouldly | Regras de domínio (status da OS, totais, estoque), validadores, mapeamento de erros. Sem banco, sem HTTP. |
| Integração (backend) | xUnit + `WebApplicationFactory` + **Testcontainers** (PostgreSQL 17 real) | Endpoints de ponta a ponta, restrições do banco, índices únicos, concorrência de estoque/financeiro, permissões por perfil. Sem banco em memória. Requer Docker. |
| Unitários/componentes (frontend) | Vitest + Testing Library + **MSW** | Serviços HTTP e telas com o cliente axios real; só o servidor é simulado na camada de rede. |
| Ponta a ponta | Playwright | Fluxos completos em navegador real contra a stack de produção (nginx + API + PostgreSQL). |

Regra: cada entrega só termina com seus testes passando. O núcleo (OS + estoque + financeiro) recebe a maior cobertura, incluindo testes de requisições simultâneas.
