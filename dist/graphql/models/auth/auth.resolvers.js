import { authService } from "./auth.service.js";
export const authResolvers = {
    Mutation: {
        loginPlataforma: (_, args) => {
            return authService.loginPlataforma(args);
        },
    },
};
//# sourceMappingURL=auth.resolvers.js.map