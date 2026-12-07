import argon2 from "argon2";
import { GraphQLError } from "graphql";
import { prisma } from "../../../lib/prisma.js";
import { emitirTokenPlataforma } from "../../context.js";
export const authService = {
    loginPlataforma: async ({ email, senha, }) => {
        const usuario = await prisma.usuarioPlataforma.findUnique({
            where: {
                email: email.trim().toLowerCase(),
            },
        });
        const senhaCorreta = usuario
            ? await argon2.verify(usuario.senhaHash, senha)
            : false;
        if (!usuario || !usuario.ativo || !senhaCorreta) {
            throw new GraphQLError("E-mail ou senha inválidos", {
                extensions: {
                    code: "UNAUTHENTICATED",
                },
            });
        }
        const token = await emitirTokenPlataforma(usuario.id);
        return {
            token,
            usuario: {
                id: usuario.id,
                nome: usuario.nome,
                email: usuario.email,
                papel: usuario.papel,
                ativo: usuario.ativo,
                criadoPorId: usuario.criadoPorId,
                ultimoLoginEm: usuario.ultimoLoginEm,
                criadoEm: usuario.criadoEm,
                atualizadoEm: usuario.atualizadoEm,
            },
        };
    },
};
//# sourceMappingURL=auth.service.js.map