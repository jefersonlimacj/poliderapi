export const etiquetasTypeDefs = `#graphql
  enum TipoEtiqueta { ATENDIMENTO SOLICITACAO AGENDAMENTO PARTICIPACAO }
  enum FiltroEtiqueta { ABERTAS VENCIDAS CONCLUIDAS PARA_HOJE AGENDA AGENDA_HOJE AGENDA_PROXIMA }
  enum OrigemRegistroEtiqueta { EQUIPE PESSOA SISTEMA }
  enum StatusAtendimento { RECEBIDO EM_ATENDIMENTO ATENDIDO NAO_ATENDIDO CANCELADO }
  enum StatusSolicitacao { RECEBIDA EM_ANALISE AGUARDANDO_RESPOSTA SOLUCIONADA SEM_SOLUCAO CANCELADA }
  enum StatusAgendamento { SOLICITADO AGENDADO CONFIRMADO REALIZADO NAO_COMPARECEU CANCELADO }
  enum StatusParticipacao { INSCRITO CONVIDADO CONFIRMADO RECUSADO PRESENTE AUSENTE CANCELADO }
  enum StatusFiltroEtiqueta {
    RECEBIDO EM_ATENDIMENTO ATENDIDO NAO_ATENDIDO EXPIRADO
    RECEBIDA EM_ANALISE AGUARDANDO_RESPOSTA SOLUCIONADA SEM_SOLUCAO CANCELADA
    SOLICITADO AGENDADO CONFIRMADO REALIZADO NAO_COMPARECEU
    INSCRITO CONVIDADO RECUSADO PRESENTE AUSENTE CANCELADO
  }
  input FiltrosDetalhadosEtiquetaInput {
    tipo: TipoEtiqueta
    criadaDe: String
    criadaAte: String
    pessoaId: ID
    responsavelId: ID
    status: StatusFiltroEtiqueta
    bairro: String
    liderancaId: ID
  }
  enum OrigemConfirmacao { PESSOA EQUIPE }
  enum TipoMovimentacaoEtiqueta { CRIACAO ALTERACAO_STATUS ALTERACAO_DADOS ATRIBUICAO OBSERVACAO REAGENDAMENTO CANCELAMENTO }
  enum OrigemMovimentacaoEtiqueta { EQUIPE PESSOA SISTEMA }
  type Etiqueta {
    protocolo: String!
    id: ID! tenantId: ID! pessoaId: ID! tipo: TipoEtiqueta! origemRegistro: OrigemRegistroEtiqueta!
    titulo: String! descricao: String criadoPorId: ID responsavelId: ID etiquetaOrigemId: ID
    criadoEm: DateTime! atualizadoEm: DateTime! pessoa: Pessoa!
    atendimento: EtiquetaAtendimento solicitacao: EtiquetaSolicitacao
    agendamento: EtiquetaAgendamento participacao: EtiquetaParticipacao
    historicos: [HistoricoEtiqueta!]!
    responsavel: OpcaoResponsavelEtiqueta
    minhaAnotacaoPrivada: AnotacaoPrivadaEtiqueta
  }
  type EtiquetaAtendimento {
    id: ID! tenantId: ID! etiquetaId: ID! status: StatusAtendimento!
    entradaEm: DateTime! iniciadoEm: DateTime atendidoEm: DateTime validadoEm: DateTime canal: String resultado: String
    validadoPorNome: String
    expirado: Boolean!
  }
  type EtiquetaSolicitacao {
    id: ID! tenantId: ID! etiquetaId: ID! status: StatusSolicitacao!
    recebidaEm: DateTime! prazoEm: DateTime respondidaEm: DateTime finalizadaEm: DateTime
    encaminhamento: String resposta: String resultadoFinal: String
  }
  type EtiquetaAgendamento {
    id: ID! tenantId: ID! etiquetaId: ID! status: StatusAgendamento!
    inicioEm: DateTime fimEm: DateTime local: String confirmadoEm: DateTime realizadoEm: DateTime observacoes: String
  }
  type EtiquetaParticipacao {
    id: ID! tenantId: ID! pessoaId: ID! etiquetaId: ID! eventoId: ID!
    status: StatusParticipacao! confirmadoEm: DateTime confirmadoPor: OrigemConfirmacao
    presencaRegistradaEm: DateTime observacoes: String evento: Evento!
    atividades: [ParticipacaoAtividadeEvento!]!
  }
  type ParticipacaoAtividadeEvento { atividade: AtividadeEvento! situacao: SituacaoAtividadeEvento }
  type AnotacaoPrivadaEtiqueta { texto: String! atualizadoEm: DateTime! }
  type FilaAtendimento { dia: String! total: Int! vezAtual: Etiqueta atendimentos: [Etiqueta!]! posicoes: [Int!]! }
  type OpcaoResponsavelEtiqueta { id: ID! nome: String! }
  enum PeriodoPainel { TODOS MES ULTIMOS_7_DIAS }
  type TotalNaturezaEtiqueta { tipo: TipoEtiqueta! total: Int! }
  type IndicadoresGabinete {
    pessoas: Int! etiquetasAbertas: Int! etiquetasVencidas: Int! etiquetasConcluidas: Int!
    pessoasComConclusoes: Int! pendentes: Int! vencidas: Int! paraHoje: Int!
    porNatureza: [TotalNaturezaEtiqueta!]!
  }
  type MovimentacaoGabinete {
    id: ID! etiquetaId: ID! protocolo: String! titulo: String! tipo: TipoEtiqueta!
    movimentacao: TipoMovimentacaoEtiqueta! autor: String statusNovo: String criadoEm: DateTime!
  }
  type HistoricoEtiqueta {
    id: ID! tenantId: ID! etiquetaId: ID!
    movimentacao: TipoMovimentacaoEtiqueta! origem: OrigemMovimentacaoEtiqueta!
    statusAnterior: String statusNovo: String observacao: String
    usuarioAutorId: ID pessoaAutoraId: ID criadoEm: DateTime!
    autor: String
  }
  # Projeção restrita para o aplicativo de Pessoas: não expõe notas internas nem histórico.
  type MinhaEtiqueta {
    id: ID! tipo: TipoEtiqueta! titulo: String! criadoEm: DateTime!
    status: String! inicioEm: DateTime eventoTitulo: String
  }
  input DadosEtiquetaInput {
    pessoaId: ID! titulo: String descricao: String responsavelId: ID etiquetaOrigemId: ID
  }
  input CriarAtendimentoInput { dados: DadosEtiquetaInput! canal: String }
  input CriarSolicitacaoInput { dados: DadosEtiquetaInput! prazoEm: DateTime encaminhamento: String }
  input CriarAgendamentoInput { dados: DadosEtiquetaInput! inicioEm: DateTime fimEm: DateTime local: String }
  input CriarParticipacaoInput { dados: DadosEtiquetaInput! eventoId: ID! atividadeIds: [ID!]! = [] }
  input AtualizarSolicitacaoInput { prazoEm: DateTime encaminhamento: String resposta: String resultadoFinal: String }
  type CanalAtendimento { id: ID! nome: String! }
  extend type Tenant { exigeValidacaoAtendimento: Boolean! }
  type PainelPublicoFila { gabinete: String! dia: String! protocoloAtual: String nomeAtual: String bipFila: Boolean! vozFila: Boolean! fraseFila: String videoFilaAtivo: Boolean! videoFilaId: String }
  extend type Query {
    painelPublicoFila(slug: String!): PainelPublicoFila
    canaisAtendimento: [CanalAtendimento!]!
    etiquetas(pessoaId: ID, tipo: TipoEtiqueta, eventoId: ID, busca: String, filtro: FiltroEtiqueta, diaAgenda: String, filtros: FiltrosDetalhadosEtiquetaInput, limit: Int = 20, offset: Int = 0): [Etiqueta!]!
    etiqueta(id: ID!): Etiqueta
    filaAtendimentoHoje(filtros: FiltrosDetalhadosEtiquetaInput, limit: Int = 20, offset: Int = 0): FilaAtendimento!
    opcoesResponsavelEtiqueta(busca: String, limit: Int = 20, offset: Int = 0): [OpcaoResponsavelEtiqueta!]!
    totalPessoasNaFilaHoje: Int!
    indicadoresGabinete(periodo: PeriodoPainel! = TODOS): IndicadoresGabinete!
    movimentacoesRecentes(limit: Int = 3, offset: Int = 0): [MovimentacaoGabinete!]!
    historicoEtiqueta(etiquetaId: ID!): [HistoricoEtiqueta!]!
    minhasEtiquetas(limit: Int = 20, offset: Int = 0): [MinhaEtiqueta!]!
  }
  extend type Mutation {
    criarCanalAtendimento(nome: String!): CanalAtendimento!
    definirExigenciaValidacaoAtendimento(exigir: Boolean!): Tenant!
    validarAtendimento(etiquetaId: ID!): Etiqueta!
    criarEtiquetaAtendimento(input: CriarAtendimentoInput!): Etiqueta!
    criarEtiquetaSolicitacao(input: CriarSolicitacaoInput!): Etiqueta!
    criarEtiquetaAgendamento(input: CriarAgendamentoInput!): Etiqueta!
    criarEtiquetaParticipacao(input: CriarParticipacaoInput!): Etiqueta!
    alterarStatusEtiqueta(etiquetaId: ID!, status: String!, observacao: String): Etiqueta!
    atribuirEtiqueta(etiquetaId: ID!, responsavelId: ID!): Etiqueta!
    definirDataAgendamento(etiquetaId: ID!, inicioEm: DateTime!, fimEm: DateTime, local: String): Etiqueta!
    atualizarDadosSolicitacao(etiquetaId: ID!, input: AtualizarSolicitacaoInput!): Etiqueta!
    registrarResultadoAtendimento(etiquetaId: ID!, resultado: String!): Etiqueta!
    registrarObservacaoEtiqueta(etiquetaId: ID!, observacao: String!): HistoricoEtiqueta!
    salvarMinhaAnotacaoPrivada(etiquetaId: ID!, texto: String!): AnotacaoPrivadaEtiqueta
    atualizarAtividadesParticipacao(etiquetaId: ID!, atividadeIds: [ID!]!): EtiquetaParticipacao!
    registrarSituacaoAtividade(etiquetaId: ID!, atividadeId: ID!, situacao: SituacaoAtividadeEvento): EtiquetaParticipacao!
    confirmarMinhaParticipacao(etiquetaId: ID!, confirmar: Boolean!): MinhaEtiqueta!
    confirmarMeuAgendamento(etiquetaId: ID!): MinhaEtiqueta!
    criarMinhaSolicitacao(titulo: String!, descricao: String!): MinhaEtiqueta!
  }
`;
