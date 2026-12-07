export const authTypeDefs = `#graphql
  type LoginPlataformaPayload {
    token: String!
    usuario: UsuarioPlataforma!
  }

  extend type Mutation {
    loginPlataforma(
      email: String!
      senha: String!
    ): LoginPlataformaPayload!
  }
`;
//# sourceMappingURL=auth.typeDefs.js.map