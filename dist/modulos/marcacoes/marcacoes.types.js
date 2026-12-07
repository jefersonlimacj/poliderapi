export const marcacoesTypeDefs = `#graphql
  enum StatusMarcacao { PENDENTE CONCLUIDA CANCELADA }
  enum EncerramentoMarcacao { CONCLUIDA CANCELADA }

  type EspecialidadeMarcacao { id: ID!, nome: String! }
  type MedicoMarcacao { id: ID!, nome: String!, crmBa: String! }
  type LiderancaMarcacao { id: ID!, nome: String! }

  type PessoaMarcacao {
    id: ID!
    nome: String!
    numeroSus: String
    cpf: String
    dataNascimento: String
    telefone: String
    telefoneSecundario: String
    lideranca: LiderancaMarcacao
  }

  type Marcacao {
    id: ID!
    etiquetaId: ID
    protocolo: String
    pessoa: PessoaMarcacao!
    especialidade: EspecialidadeMarcacao!
    tipoExame: String!
    dataAtendimento: String
    retorno: Boolean!
    dataConsulta: String
    medico: MedicoMarcacao
    observacao: String
    status: StatusMarcacao!
  }

  input FiltroMarcacoes {
    busca: String
    liderancaId: ID
    especialidadeId: ID
    status: StatusMarcacao
  }

  input CriarMarcacaoInput {
    etiquetaId: ID
    pessoaId: ID
    especialidadeId: ID!
    tipoExame: String!
    retorno: Boolean!
    dataConsulta: String
    medicoId: ID
    observacao: String
  }

  extend type Query {
    marcacoes(filtro: FiltroMarcacoes, limit: Int, offset: Int): [Marcacao!]!
    marcacoesParaExportacao(filtro: FiltroMarcacoes): [Marcacao!]!
    especialidadesMarcacao: [EspecialidadeMarcacao!]!
    medicosMarcacao: [MedicoMarcacao!]!
  }

  extend type Mutation {
    criarMarcacao(input: CriarMarcacaoInput!): Marcacao!
    encerrarMarcacao(id: ID!, status: EncerramentoMarcacao!): Marcacao!
    criarEspecialidadeMarcacao(nome: String!): EspecialidadeMarcacao!
    criarMedicoMarcacao(nome: String!, crmBa: String!): MedicoMarcacao!
  }
`;
//# sourceMappingURL=marcacoes.types.js.map