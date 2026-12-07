import argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { equipe } from "../../graphql/guards.js";
import { emailNormalizado, erro, id, pagina, seguro, texto, transacaoSerializavel, validarNovaSenha } from "../../graphql/helpers.js";
export const equipeResolvers = {
    Query: {
        minhaContaEquipe: (_, __, ctx) => {
            const a = equipe(ctx);
            return prisma.usuarioTenant.findUniqueOrThrow({ where: { tenantId_id: { tenantId: a.tenantId, id: a.id } } });
        },
        usuariosTenant: (_, args, ctx) => {
            const a = equipe(ctx, ["LIDER", "COORDENADOR"]);
            return prisma.usuarioTenant.findMany({ where: { tenantId: a.tenantId }, ...pagina(args), orderBy: { id: "desc" } });
        },
        usuarioTenant: (_, { id: uid }, ctx) => {
            const a = equipe(ctx);
            if (a.papel === "ASSESSOR" && a.id !== id(uid))
                return erro("Sem permissão", "FORBIDDEN");
            return prisma.usuarioTenant.findUnique({ where: { tenantId_id: { tenantId: a.tenantId, id: id(uid) } } });
        },
    },
    Mutation: {
        criarUsuarioTenant: async (_, { input }, ctx) => {
            const a = equipe(ctx, ["LIDER"]);
            validarNovaSenha(input.senha);
            const senhaHash = await argon2.hash(input.senha);
            return seguro(() => transacaoSerializavel(async (tx) => {
                const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: a.tenantId }, include: { plano: true } });
                if (await tx.usuarioTenant.count({ where: { tenantId: a.tenantId, ativo: true } }) >= tenant.plano.limiteUsuarios)
                    return erro("Limite de usuários do plano atingido", "FORBIDDEN");
                return tx.usuarioTenant.create({ data: { tenantId: a.tenantId, nome: texto(input.nome, "Nome", 150), email: emailNormalizado(input.email), senhaHash, telefone: input.telefone || null, papel: input.papel } });
            }));
        },
        editarUsuarioTenant: async (_, { id: uid, input }, ctx) => {
            const a = equipe(ctx, ["LIDER"]), idUsuario = id(uid);
            if (input.nome === null || input.email === null || input.papel === null || input.ativo === null)
                return erro("Campos obrigatórios não podem ser nulos");
            return seguro(() => transacaoSerializavel(async (tx) => {
                const u = await tx.usuarioTenant.findUnique({ where: { tenantId_id: { tenantId: a.tenantId, id: idUsuario } } });
                if (!u)
                    return erro("Usuário não encontrado", "NOT_FOUND");
                if (u.id === a.id && (input.ativo === false || (input.papel !== undefined && input.papel !== "LIDER")))
                    return erro("Não é permitido desativar ou rebaixar o próprio usuário");
                if (u.papel === "LIDER" && (input.ativo === false || (input.papel !== undefined && input.papel !== "LIDER"))) {
                    const total = await tx.usuarioTenant.count({ where: { tenantId: a.tenantId, papel: "LIDER", ativo: true } });
                    if (total <= 1)
                        return erro("O tenant precisa de pelo menos um líder ativo");
                }
                if (!u.ativo && input.ativo === true) {
                    const t = await tx.tenant.findUniqueOrThrow({ where: { id: a.tenantId }, include: { plano: true } });
                    if (await tx.usuarioTenant.count({ where: { tenantId: a.tenantId, ativo: true } }) >= t.plano.limiteUsuarios)
                        return erro("Limite de usuários do plano atingido");
                }
                return tx.usuarioTenant.update({ where: { tenantId_id: { tenantId: a.tenantId, id: idUsuario } }, data: {
                        ...input,
                        ...(input.nome !== undefined ? { nome: texto(input.nome, "Nome", 150) } : {}),
                        ...(input.email !== undefined ? { email: emailNormalizado(input.email) } : {}),
                    } });
            }));
        },
    },
};
//# sourceMappingURL=equipe.resolvers.js.map