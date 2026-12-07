import { erro } from "./helpers.js";
export function plataforma(ctx, somenteOwner = false) {
    if (ctx.ator?.tipo !== "PLATAFORMA")
        return erro("Autenticação da plataforma necessária", "FORBIDDEN");
    if (somenteOwner && ctx.ator.papel !== "OWNER")
        return erro("Operação exclusiva do OWNER", "FORBIDDEN");
    return ctx.ator;
}
export function equipe(ctx, papeis) {
    if (ctx.ator?.tipo !== "EQUIPE")
        return erro("Autenticação da equipe necessária", "FORBIDDEN");
    if (papeis && !papeis.includes(ctx.ator.papel))
        return erro("Permissão insuficiente", "FORBIDDEN");
    return ctx.ator;
}
export function pessoa(ctx) {
    if (ctx.ator?.tipo !== "PESSOA")
        return erro("Autenticação do App Pessoas necessária", "FORBIDDEN");
    return ctx.ator;
}
export function podeGerirEtiqueta(ator, e) {
    if (ator.papel !== "ASSESSOR")
        return;
    if (e.responsavelId !== ator.id && e.criadoPorId !== ator.id)
        return erro("Etiqueta não atribuída a este assessor", "FORBIDDEN");
}
//# sourceMappingURL=guards.js.map