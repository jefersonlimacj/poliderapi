export const plataformaTypeDefs = `#graphql
  enum StatusTenant { EM_IMPLANTACAO ATIVO SUSPENSO ENCERRADO }
  enum StatusLicenca { PENDENTE EM_TESTE ATIVA BLOQUEADA CANCELADA }
  enum PapelPlataforma { OWNER SELLER }
  type UsuarioPlataforma {
    id: ID! nome: String! email: String! papel: PapelPlataforma! ativo: Boolean!
    criadoPorId: ID ultimoLoginEm: String criadoEm: String! atualizadoEm: String!
  }
  type Plano {
    id: ID! nome: String! codigo: String! descricao: String ativo: Boolean!
    limiteUsuarios: Int! limitePessoas: Int limiteAtendimentosMensais: Int limiteArmazenamentoMB: Int!
    permiteUploads: Boolean! permiteRelatorios: Boolean! permiteAgenda: Boolean! permiteMarcacoes: Boolean!
    permiteLiderancas: Boolean! exigeLideranca: Boolean! permiteEventos: Boolean!
    criadoEm: DateTime! atualizadoEm: DateTime!
  }
  type Tenant {
    id: ID! nome: String! slug: String! emailContato: String telefoneContato: String
    status: StatusTenant! planoId: ID! plano: Plano! criadoPorId: ID
    licenca: LicencaTenant criadoEm: DateTime! atualizadoEm: DateTime!
  }
  type ResumoGabinetePlataforma { gabinete: Tenant! uso: UsoPlanoGabinete! }
  type UsoPlanoGabinete {
    usuariosAtivos: Int! usuariosCadastrados: Int! pessoasAtivas: Int!
    atendimentosNoMes: Int! etiquetasEmitidas: Int! marcacoesRegistradas: Int!
  }
  type LicencaTenant {
    id: ID! tenantId: ID! status: StatusLicenca!
    inicioEm: DateTime expiraEm: DateTime bloqueadaEm: DateTime motivoBloqueio: String
    criadoEm: DateTime! atualizadoEm: DateTime!
  }
  input CriarPlanoInput {
    nome: String! codigo: String! descricao: String
    limiteUsuarios: Int! limitePessoas: Int limiteAtendimentosMensais: Int
    limiteArmazenamentoMB: Int! permiteUploads: Boolean = false
    permiteRelatorios: Boolean = false permiteAgenda: Boolean = false permiteMarcacoes: Boolean = false
    permiteLiderancas: Boolean = false exigeLideranca: Boolean = false permiteEventos: Boolean
  }
  input EditarPlanoInput {
    nome: String descricao: String ativo: Boolean
    limiteUsuarios: Int limitePessoas: Int limiteAtendimentosMensais: Int
    limiteArmazenamentoMB: Int permiteUploads: Boolean
    permiteRelatorios: Boolean permiteAgenda: Boolean permiteMarcacoes: Boolean
    permiteLiderancas: Boolean exigeLideranca: Boolean permiteEventos: Boolean
  }
  input CriarTenantInput {
    nome: String! slug: String! emailContato: String telefoneContato: String planoId: ID
  }
  input EditarTenantInput { nome: String emailContato: String telefoneContato: String }
  input CriarVendedorInput { nome: String! email: String! senha: String! }
  input CriarSellerInput { nome: String! email: String! senha: String! }
  input AtualizarSellerInput { nome: String email: String }
  input CriarLiderInicialInput { tenantId: ID! nome: String! email: String! senha: String! telefone: String }
  input ConfirmarAcaoGabineteInput { tenantId: ID! slug: String! senha: String! }
  extend type Query {
    planos(ativos: Boolean, limit: Int = 20, offset: Int = 0): [Plano!]!
    plano(id: ID!): Plano
    tenants(limit: Int = 20, offset: Int = 0): [Tenant!]!
    gabinetesComUso(limit: Int = 20, offset: Int = 0): [ResumoGabinetePlataforma!]!
    tenant(id: ID!): Tenant
    usuariosPlataforma(limit: Int = 20, offset: Int = 0): [UsuarioPlataforma!]!
    meuUsuarioPlataforma: UsuarioPlataforma!
    listarSellers(limit: Int = 20, offset: Int = 0): [UsuarioPlataforma!]!
    buscarSeller(id: ID!): UsuarioPlataforma
    meuGabinete: Tenant!
  }
  extend type Mutation {
    criarPlano(input: CriarPlanoInput!): Plano!
    editarPlano(id: ID!, input: EditarPlanoInput!): Plano!
    criarTenant(input: CriarTenantInput!): Tenant!
    editarTenant(id: ID!, input: EditarTenantInput!): Tenant!
    limparDadosGabinete(input: ConfirmarAcaoGabineteInput!): Boolean!
    excluirGabinete(input: ConfirmarAcaoGabineteInput!): Boolean!
    alterarPlanoTenant(tenantId: ID!, planoId: ID!): Tenant!
    ativarLicenca(tenantId: ID!, expiraEm: DateTime, emTeste: Boolean = false): LicencaTenant!
    bloquearLicenca(tenantId: ID!, motivo: String!): LicencaTenant!
    criarVendedor(input: CriarVendedorInput!): UsuarioPlataforma!
    criarSeller(input: CriarSellerInput!): UsuarioPlataforma!
    atualizarSeller(id: ID!, input: AtualizarSellerInput!): UsuarioPlataforma!
    alterarStatusSeller(id: ID!, ativo: Boolean!): UsuarioPlataforma!
    alterarAtivoUsuarioPlataforma(id: ID!, ativo: Boolean!): UsuarioPlataforma!
    criarLiderInicial(input: CriarLiderInicialInput!): UsuarioTenant!
  }
`;

