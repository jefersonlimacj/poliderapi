export const pessoasTypeDefs = `#graphql
  enum SexoPessoa { MASCULINO FEMININO NAO_INFORMADO }
  type Pessoa {
    sexo: SexoPessoa! fotoUrl: String
    id: ID! tenantId: ID! nome: String! nomeCadastro: String! telefone: String email: String
    dataNascimento: DateTime municipio: String bairro: String ativo: Boolean!
    telefoneSecundario: String cpf: String cpfPendente: Boolean! rg: String numeroSus: String tituloEleitor: String
    logradouro: String numeroEndereco: String cep: String liderancaId: ID
    lideranca: Lideranca flags: [FlagPessoa!]!
    totalEtiquetas: Int!
    criadoEm: DateTime! atualizadoEm: DateTime!
  }
  type AcessoPessoa {
    id: ID! tenantId: ID! pessoaId: ID! login: String! ativo: Boolean!
    verificadoEm: DateTime ultimoLoginEm: DateTime criadoEm: DateTime! atualizadoEm: DateTime!
  }
  input CriarPessoaInput {
    sexo: SexoPessoa fotoBase64: String
    nome: String telefone: String email: String dataNascimento: DateTime
    municipio: String bairro: String
    telefoneSecundario: String cpf: String! rg: String numeroSus: String tituloEleitor: String
    logradouro: String numeroEndereco: String cep: String liderancaId: ID
  }
  input EditarPessoaInput {
    sexo: SexoPessoa fotoBase64: String
    nome: String telefone: String email: String dataNascimento: DateTime
    municipio: String bairro: String ativo: Boolean
    telefoneSecundario: String cpf: String rg: String numeroSus: String tituloEleitor: String
    logradouro: String numeroEndereco: String cep: String liderancaId: ID
  }
  type Lideranca {
    id: ID! nome: String! telefone: String telefoneSecundario: String email: String bairro: String
    totalPessoas: Int!
  }
  type FlagPessoa { id: ID! nome: String! cor: String! }
  type OpcaoLideranca { id: ID! nome: String! }
  enum CampoObrigatorioPessoa {
    nome telefone telefoneSecundario email dataNascimento rg numeroSus tituloEleitor
    logradouro numeroEndereco bairro municipio cep liderancaId
  }
  extend type Tenant {
    camposObrigatoriosPessoa: [CampoObrigatorioPessoa!]!
  }
  type ErroImportacaoPessoa {
    linha: Int
    mensagem: String!
  }
  type ResultadoImportacaoPessoas {
    total: Int!
    novas: Int!
    existentes: Int!
    criadas: Int!
    atualizadas: Int!
    semAlteracao: Int!
    cpfsComZeroRestaurado: Int!
    totalErros: Int!
    erros: [ErroImportacaoPessoa!]!
    colunasIgnoradas: [String!]!
  }
  input CriarLiderancaInput {
    nome: String! telefone: String telefoneSecundario: String email: String bairro: String
  }
  input EditarLiderancaInput {
    nome: String telefone: String telefoneSecundario: String email: String bairro: String
  }
  type DistribuicaoPessoas {
    totalAtivos: Int!
    grupos: [GrupoGeograficoPessoas!]!
  }
  type GrupoGeograficoPessoas {
    municipio: String
    bairro: String
    total: Int!
  }
  extend type Query {
    distribuicaoPessoas: DistribuicaoPessoas!
    exportarPessoasCsv(modelo: Boolean! = false): String!
    pessoas(busca: String, pessoaId: ID, ativo: Boolean, flagId: ID, semFlag: Boolean, limit: Int = 20, offset: Int = 0): [Pessoa!]!
    pessoa(id: ID!): Pessoa
    minhaPessoa: Pessoa!
    acessoPessoa(pessoaId: ID!): AcessoPessoa
    liderancas(busca: String, limit: Int = 20, offset: Int = 0): [Lideranca!]!
    opcoesLideranca(busca: String, limit: Int = 20, offset: Int = 0): [OpcaoLideranca!]!
    flagsPessoa: [FlagPessoa!]!
    aniversariantesHoje(limit: Int = 20, offset: Int = 0): [Pessoa!]!
    totalAniversariantesHoje: Int!
  }
  extend type Mutation {
    definirCamposObrigatoriosPessoa(campos: [CampoObrigatorioPessoa!]!): [CampoObrigatorioPessoa!]!
    importarPessoasCsv(csv: String!, liderancaPadraoId: ID, confirmar: Boolean!, recuperarZeroCpf: Boolean! = false): ResultadoImportacaoPessoas!
    criarPessoa(input: CriarPessoaInput!): Pessoa!
    editarPessoa(id: ID!, input: EditarPessoaInput!): Pessoa!
    configurarAcessoPessoa(pessoaId: ID!, login: String!, senha: String!): AcessoPessoa!
    definirAtivoAcessoPessoa(pessoaId: ID!, ativo: Boolean!): AcessoPessoa!
    criarLideranca(input: CriarLiderancaInput!): Lideranca!
    editarLideranca(id: ID!, input: EditarLiderancaInput!): Lideranca!
    criarFlagPessoa(nome: String!, cor: String!): FlagPessoa!
    editarFlagPessoa(id: ID!, nome: String!, cor: String!): FlagPessoa!
    definirFlagsPessoa(pessoaId: ID!, flagIds: [ID!]!): Pessoa!
  }
`;
