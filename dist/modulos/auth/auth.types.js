export const authTypeDefs = `#graphql
  enum TipoConta { PLATAFORMA EQUIPE PESSOA }
  type Sessao { token: String!, tipo: TipoConta!, nome: String!, tenantId: ID, papel: String }
  input LoginTenantInput { tenantSlug: String!, email: String!, senha: String! }
  input LoginPessoaInput { tenantSlug: String!, login: String!, senha: String! }
  extend type Mutation {
    loginEquipe(input: LoginTenantInput!): Sessao!
    loginPessoa(input: LoginPessoaInput!): Sessao!
    alterarMinhaSenha(senhaAtual: String!, novaSenha: String!): Boolean!
  }
`;
//# sourceMappingURL=auth.types.js.map