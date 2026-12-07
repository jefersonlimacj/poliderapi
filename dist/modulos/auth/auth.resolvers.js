import argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { emitirToken, licencaValida } from "../../graphql/context.js";
import { emailNormalizado, erro, validarNovaSenha } from "../../graphql/helpers.js";
import { equipe, pessoa, plataforma } from "../../graphql/guards.js";
const loginInvalido = () => erro("Credenciais inválidas", "UNAUTHENTICATED");
async function autenticar(hash, senha) {
    try {
        return await argon2.verify(hash, senha);
    }
    catch {
        return false;
    }
}
async function sessao(ator, nome) {
    return { token: await emitirToken(ator), tipo: ator.tipo, nome, papel: "papel" in ator ? ator.papel : null, tenantId: "tenantId" in ator ? String(ator.tenantId) : null };
}
export const authResolvers = {
    Mutation: {
        loginEquipe: async (_, { input }) => {
            const tenant = await prisma.tenant.findUnique({ where: { slug: input.tenantSlug.trim().toLowerCase() }, include: { licenca: true } });
            if (!tenant || !licencaValida(tenant))
                return loginInvalido();
            const u = await prisma.usuarioTenant.findUnique({ where: { tenantId_email: { tenantId: tenant.id, email: emailNormalizado(input.email) } } });
            if (!u?.ativo || !(await autenticar(u.senhaHash, input.senha)))
                return loginInvalido();
            await prisma.usuarioTenant.update({ where: { tenantId_id: { tenantId: tenant.id, id: u.id } }, data: { ultimoLoginEm: new Date() } });
            return sessao({ tipo: "EQUIPE", id: u.id, tenantId: u.tenantId, papel: u.papel }, u.nome);
        },
        loginPessoa: async (_, { input }) => {
            const tenant = await prisma.tenant.findUnique({ where: { slug: input.tenantSlug.trim().toLowerCase() }, include: { licenca: true } });
            if (!tenant || !licencaValida(tenant))
                return loginInvalido();
            const a = await prisma.acessoPessoa.findUnique({ where: { tenantId_login: { tenantId: tenant.id, login: input.login.trim().toLowerCase() } }, include: { pessoa: true } });
            if (!a?.ativo || !a.pessoa.ativo || !(await autenticar(a.senhaHash, input.senha)))
                return loginInvalido();
            await prisma.acessoPessoa.update({ where: { id: a.id }, data: { ultimoLoginEm: new Date() } });
            return sessao({ tipo: "PESSOA", id: a.id, tenantId: tenant.id, pessoaId: a.pessoaId }, a.pessoa.nome);
        },
        alterarMinhaSenha: async (_, { senhaAtual, novaSenha }, ctx) => {
            validarNovaSenha(novaSenha);
            if (ctx.ator?.tipo === "PLATAFORMA") {
                const a = plataforma(ctx);
                const u = await prisma.usuarioPlataforma.findUniqueOrThrow({ where: { id: a.id } });
                if (!(await autenticar(u.senhaHash, senhaAtual)))
                    return erro("Senha atual incorreta");
                await prisma.usuarioPlataforma.update({ where: { id: a.id }, data: { senhaHash: await argon2.hash(novaSenha) } });
            }
            else if (ctx.ator?.tipo === "EQUIPE") {
                const a = equipe(ctx);
                const u = await prisma.usuarioTenant.findUniqueOrThrow({ where: { tenantId_id: { tenantId: a.tenantId, id: a.id } } });
                if (!(await autenticar(u.senhaHash, senhaAtual)))
                    return erro("Senha atual incorreta");
                await prisma.usuarioTenant.update({ where: { tenantId_id: { tenantId: a.tenantId, id: a.id } }, data: { senhaHash: await argon2.hash(novaSenha) } });
            }
            else {
                const a = pessoa(ctx);
                const u = await prisma.acessoPessoa.findUniqueOrThrow({ where: { id: a.id } });
                if (!(await autenticar(u.senhaHash, senhaAtual)))
                    return erro("Senha atual incorreta");
                await prisma.acessoPessoa.update({ where: { id: a.id }, data: { senhaHash: await argon2.hash(novaSenha) } });
            }
            return true;
        },
    }
};
//# sourceMappingURL=auth.resolvers.js.map