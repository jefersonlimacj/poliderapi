export const eventosTypeDefs = `#graphql
  enum StatusEvento { PLANEJADO CONFIRMADO REALIZADO CANCELADO }
  enum SituacaoAtividadeEvento { FEITO NAO_PARTICIPOU }
  type AtividadeEvento { id: ID! nome: String! }
  type RankingAtividadeEvento { atividade: AtividadeEvento! inscricoes: Int! feitos: Int! }
  type IndicadoresEvento {
    inscritos: Int! confirmados: Int! presentes: Int! ranking: [RankingAtividadeEvento!]!
  }
  type Evento {
    id: ID! tenantId: ID! titulo: String! descricao: String local: String
    inicioEm: DateTime! fimEm: DateTime status: StatusEvento!
    criadoPorId: ID criadoEm: DateTime! atualizadoEm: DateTime!
    permiteMultiplasAtividades: Boolean! atividades: [AtividadeEvento!]!
    indicadores: IndicadoresEvento!
  }
  input CriarEventoInput {
    titulo: String! descricao: String local: String inicioEm: DateTime! fimEm: DateTime
    atividades: [String!] permiteMultiplasAtividades: Boolean
  }
  input EditarEventoInput {
    titulo: String descricao: String local: String inicioEm: DateTime fimEm: DateTime status: StatusEvento
    atividades: [String!] permiteMultiplasAtividades: Boolean
  }

  type TotaisParticipacaoEvento {
    total: Int! pendentes: Int! confirmados: Int! presentes: Int! ausentes: Int! cancelados: Int!
  }
  type RelatorioAtividadeEvento {
    id: ID! nome: String! capacidade: Int
    total: Int! pendentes: Int! confirmados: Int! presentes: Int! ausentes: Int! cancelados: Int! feitos: Int!
  }
  type RelatorioEvento {
    evento: Evento! totais: TotaisParticipacaoEvento! atividades: [RelatorioAtividadeEvento!]!
  }
  type PessoaParticipanteEvento { id: ID! nome: String! telefone: String telefoneSecundario: String }
  type RegistroAtividadeParticipante { atividadeId: ID! situacao: SituacaoAtividadeEvento }
  type ParticipanteEvento {
    id: ID! etiquetaId: ID! protocolo: String! criadoEm: DateTime! status: StatusParticipacao!
    pessoa: PessoaParticipanteEvento! atividades: [RegistroAtividadeParticipante!]!
  }
  input CapacidadeAtividadeInput { atividadeId: ID! capacidade: Int }
  extend type Query {
    relatorioEvento(id: ID!): RelatorioEvento
    participantesEvento(eventoId: ID!, busca: String, status: StatusParticipacao, atividadeId: ID, limit: Int = 20, offset: Int = 0): [ParticipanteEvento!]!
    eventos(busca: String, limit: Int = 20, offset: Int = 0): [Evento!]!
    evento(id: ID!): Evento
  }
  extend type Mutation {
    definirCapacidadesEvento(eventoId: ID!, atividades: [CapacidadeAtividadeInput!]!): Boolean!
    criarEvento(input: CriarEventoInput!): Evento!
    editarEvento(id: ID!, input: EditarEventoInput!): Evento!
  }
`;
