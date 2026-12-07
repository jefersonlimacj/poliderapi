import { GraphQLError } from "graphql";
import { Prisma } from "../generated/prisma/client.js";
export function erro(message, code = "BAD_USER_INPUT") {
    throw new GraphQLError(message, { extensions: { code } });
}
export function validarNovaSenha(senha) {
    if (senha.length < 4)
        erro("A senha deve ter pelo menos 4 caracteres");
}
export function id(value) {
    if (typeof value === "string" && !/^[1-9]\d*$/.test(value))
        return erro("Identificador inválido");
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n <= 0 || n > 2147483647)
        return erro("Identificador inválido");
    return n;
}
export function pagina(args) {
    const take = args.limit ?? 20;
    const skip = args.offset ?? 0;
    if (!Number.isInteger(take) || take < 1 || take > 100 || !Number.isInteger(skip) || skip < 0)
        return erro("Paginação inválida: limit de 1 a 100 e offset >= 0");
    return { take, skip };
}
export function texto(v, nome = "Campo", max = 255) {
    if (typeof v !== "string")
        return erro(`${nome} inválido`);
    const t = v.trim();
    if (!t || t.length > max)
        return erro(`${nome} deve conter de 1 a ${max} caracteres`);
    return t;
}
export const emailNormalizado = (v) => {
    const email = texto(v, "E-mail", 255).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return erro("E-mail inválido");
    return email;
};
export function verificarDataFutura(date) {
    if (date && date <= new Date())
        return erro("A expiração deve estar no futuro");
}
export function intervaloMensalUtc(data = new Date()) {
    return { gte: new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth(), 1)), lt: new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + 1, 1)) };
}
export function tratarPrisma(e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === "P2002")
            return erro("Já existe registro com o mesmo valor único", "CONFLICT");
        if (e.code === "P2025")
            return erro("Registro não encontrado", "NOT_FOUND");
        if (e.code === "P2003")
            return erro("Registro referenciado não existe", "BAD_USER_INPUT");
    }
    throw e;
}
export async function seguro(run) {
    try {
        return await run();
    }
    catch (e) {
        tratarPrisma(e);
    }
}
export async function transacaoSerializavel(run) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
        try {
            // A serialização evita que cadastros simultâneos ultrapassem limites por leitura concorrente.
            return await (await import("../lib/prisma.js")).prisma.$transaction(run, {
                isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
                timeout: 10000,
            });
        }
        catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034" && tentativa < 2)
                continue;
            tratarPrisma(e);
        }
    }
    return erro("Tente novamente", "INTERNAL_SERVER_ERROR");
}
//# sourceMappingURL=helpers.js.map