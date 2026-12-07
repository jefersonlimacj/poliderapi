# PoliderAPI

API GraphQL com Apollo Server, Prisma e PostgreSQL. O processo escuta em `127.0.0.1:4000` por padrão. `HOST` e `PORT` configuram o endereço de escuta.

## Execução

Configure `DATABASE_URL` com a conexão PostgreSQL, `JWT_SECRET` com pelo menos 32 bytes e `PLANO_PADRAO_CODIGO` para o cadastro de gabinetes quando o plano não é informado.

```sh
pnpm exec prisma validate --config prisma7.config.ts
pnpm exec prisma generate --config prisma7.config.ts
pnpm build
pnpm start
```

Para aplicar as migrações ao banco indicado por `DATABASE_URL`, use `pnpm exec prisma migrate deploy --config prisma7.config.ts`.

### Migração de CPF obrigatório

A migração `20261205000100_cpf_e_regras_pessoa` cria a configuração de campos obrigatórios e indexa os CPFs de 11 dígitos sem conflito no gabinete. Os cadastros antigos com CPF ausente, fora do formato ou repetido ficam disponíveis em **Pessoas** com a indicação **CPF pendente**. O PostgreSQL exige CPF de 11 dígitos e unicidade no gabinete para novas pessoas e para alterações de CPF.

Use [a consulta de conferência](prisma/verificar-cpf.sql) para obter o gabinete, o ID da pessoa e a pendência. Se dois cadastros têm o mesmo CPF, confira os documentos e corrija primeiro o cadastro ao qual o número não pertence. Em seguida, salve o CPF conferido no cadastro do titular. A importação sinaliza os CPFs que ainda aguardam conferência.

## Contratos do gabinete

| Tela | Operações GraphQL |
| --- | --- |
| Visão geral | `meuGabinete`, `indicadoresGabinete`, `movimentacoesRecentes`, `aniversariantesHoje` |
| Pessoas e Flags | `pessoas`, `criarPessoa`, `editarPessoa`, `flagsPessoa`, `criarFlagPessoa`, `editarFlagPessoa`, `definirFlagsPessoa` |
| Lideranças | `liderancas`, `opcoesLideranca`, `criarLideranca`, `editarLideranca` |
| Etiquetas, fila e agenda | `etiquetas` com busca por protocolo e filtros, `filaAtendimentoHoje`, `alterarStatusEtiqueta`, `definirDataAgendamento` |
| Eventos | `eventos`, `criarEvento`, `editarEvento`, `criarEtiquetaParticipacao`, `registrarSituacaoAtividade` |
| Notas | `registrarObservacaoEtiqueta`, `salvarMinhaAnotacaoPrivada`, `Etiqueta.minhaAnotacaoPrivada` |

A equipe autentica com `loginEquipe` e envia o token em `Authorization: Bearer`. As operações usam o gabinete da sessão. O plano controla agenda, eventos, liderança e os limites de cadastro. A fila segue o dia de `America/Bahia` e desempata pela etiqueta quando dois atendimentos têm o mesmo horário de entrada. Eventos mantêm a data de início obrigatória.
