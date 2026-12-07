import { erro } from "./helpers.js";
import type { Contexto } from "./context.js";

type Plataforma = Extract<NonNullable<Contexto["ator"]>, {tipo: "PLATAFORMA"}>;
type Equipe = Extract<NonNullable<Contexto["ator"]>, {tipo: "EQUIPE"}>;
type Pessoa = Extract<NonNullable<Contexto["ator"]>, {tipo: "PESSOA"}>;

export function plataforma(ctx: Contexto, somenteOwner = false): Plataforma {
  if (ctx.ator?.tipo !== "PLATAFORMA") return erro("Autenticação da plataforma necessária", "FORBIDDEN");
  if (somenteOwner && ctx.ator.papel !== "OWNER") return erro("Operação exclusiva do OWNER", "FORBIDDEN");
  return ctx.ator;
}
export function equipe(ctx: Contexto, papeis?: Array<Equipe["papel"]>): Equipe {
  if (ctx.ator?.tipo !== "EQUIPE") return erro("Autenticação da equipe necessária", "FORBIDDEN");
  if (papeis && !papeis.includes(ctx.ator.papel)) return erro("Permissão insuficiente", "FORBIDDEN");
  return ctx.ator;
}
export function pessoa(ctx: Contexto): Pessoa {
  if (ctx.ator?.tipo !== "PESSOA") return erro("Autenticação do App Pessoas necessária", "FORBIDDEN");
  return ctx.ator;
}
export function podeGerirEtiqueta(ator: Equipe, e: {criadoPorId: number|null; responsavelId: number|null}) {
  if (ator.papel !== "ASSESSOR") return;
  if (e.responsavelId !== ator.id && e.criadoPorId !== ator.id) return erro("Etiqueta não atribuída a este assessor", "FORBIDDEN");
}

