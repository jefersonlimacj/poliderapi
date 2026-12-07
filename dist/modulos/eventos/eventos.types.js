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
  extend type Query {
    eventos(busca: String, limit: Int = 20, offset: Int = 0): [Evento!]!
    evento(id: ID!): Evento
  }
  extend type Mutation {
    criarEvento(input: CriarEventoInput!): Evento!
    editarEvento(id: ID!, input: EditarEventoInput!): Evento!
  }
`;
//# sourceMappingURL=eventos.types.js.map