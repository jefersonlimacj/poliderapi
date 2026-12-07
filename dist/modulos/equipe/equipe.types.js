export const equipeTypeDefs = `#graphql
  enum PapelUsuarioTenant { LIDER COORDENADOR ASSESSOR }
  type UsuarioTenant {
    id: ID! tenantId: ID! nome: String! email: String! telefone: String
    papel: PapelUsuarioTenant! ativo: Boolean! ultimoLoginEm: DateTime
    criadoEm: DateTime! atualizadoEm: DateTime!
  }
  input CriarUsuarioTenantInput {
    nome: String! email: String! telefone: String senha: String! papel: PapelUsuarioTenant!
  }
  input EditarUsuarioTenantInput {
    nome: String email: String telefone: String ativo: Boolean papel: PapelUsuarioTenant
  }
  extend type Query {
    minhaContaEquipe: UsuarioTenant!
    usuariosTenant(limit: Int = 20, offset: Int = 0): [UsuarioTenant!]!
    usuarioTenant(id: ID!): UsuarioTenant
  }
  extend type Mutation {
    criarUsuarioTenant(input: CriarUsuarioTenantInput!): UsuarioTenant!
    editarUsuarioTenant(id: ID!, input: EditarUsuarioTenantInput!): UsuarioTenant!
  }
`;
//# sourceMappingURL=equipe.types.js.map