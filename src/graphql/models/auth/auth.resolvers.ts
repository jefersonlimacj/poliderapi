import { authService } from "./auth.service.js";

type LoginPlataformaArgs = {
  email: string;
  senha: string;
};

export const authResolvers = {
  Mutation: {
    loginPlataforma: (_: unknown, args: LoginPlataformaArgs) => {
      return authService.loginPlataforma(args);
    },
  },
};
