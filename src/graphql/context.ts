import "dotenv/config";
import { SignJWT, jwtVerify } from "jose";
import { GraphQLError } from "graphql";
import { prisma } from "../lib/prisma.js";

export type Ator =
  | { tipo: "PLATAFORMA"; id: number; papel: "OWNER" | "SELLER" }
  | { tipo: "EQUIPE"; id: number; tenantId: number; papel: "LIDER" | "COORDENADOR" | "ASSESSOR" }
  | { tipo: "PESSOA"; id: number; tenantId: number; pessoaId: number };
export type Contexto = { ator: Ator | null };
const issuer = "polider-api";
const audience = "polider-app";
function chave() {
  const segredo = process.env.JWT_SECRET;
  if (!segredo || Buffer.byteLength(segredo,"utf8") < 32) throw new Error("JWT_SECRET deve ter no mínimo 32 bytes");
  return new TextEncoder().encode(segredo);
}
function assinarToken(tipo: Ator["tipo"], id: number, publico: string, duracao: string, tenantId?: number) {
  return new SignJWT({ tipo, tenantId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(publico)
    .setSubject(String(id))
    .setIssuedAt()
    .setExpirationTime(duracao)
    .sign(chave());
}

export function emitirToken(ator: Ator): Promise<string> {
  return assinarToken(ator.tipo, ator.id, audience, "12h", "tenantId" in ator ? ator.tenantId : undefined);
}

export function licencaValida(tenant: { status: string; licenca: {status: string; inicioEm: Date | null; expiraEm: Date | null} | null }): boolean {
  if (tenant.status !== "ATIVO" || !tenant.licenca) return false;
  const l = tenant.licenca;
  const agora = new Date();
  return ["ATIVA", "EM_TESTE"].includes(l.status)
    && l.inicioEm !== null && l.inicioEm <= agora
    && (l.expiraEm === null || l.expiraEm > agora)
    && (l.status !== "EM_TESTE" || l.expiraEm !== null);
}
export async function criarContexto(header?: string): Promise<Contexto> {
  if (!header) return { ator: null };
  const token = /^Bearer ([^\s]+)$/i.exec(header.trim())?.[1];
  if (!token) throw new GraphQLError("Token inválido", { extensions: { code: "UNAUTHENTICATED" } });
  try {
    const { payload } = await jwtVerify(token, chave(), { issuer, audience: [audience, "polider-plataforma"], algorithms: ["HS256"] });
    if (typeof payload.exp !== "number" || typeof payload.iat !== "number" || !/^[1-9]\d*$/.test(payload.sub ?? "")) throw new Error("Token incompleto");
    const id = Number(payload.sub);
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error("sub inválido");
    if (payload.tipo === "PLATAFORMA") {
      const u = await prisma.usuarioPlataforma.findUnique({ where: { id } });
      if (!u?.ativo) throw new Error("Conta desativada");
      return { ator: { tipo: "PLATAFORMA", id: u.id, papel: u.papel } };
    }
    const tenantId = Number(payload.tenantId);
    if (!Number.isSafeInteger(tenantId) || tenantId <= 0) throw new Error("tenant inválido");
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, include: { licenca: true } });
    if (!tenant || !licencaValida(tenant)) throw new Error("Tenant sem licença ativa");
    if (payload.tipo === "EQUIPE") {
      const u = await prisma.usuarioTenant.findUnique({ where: { tenantId_id: { tenantId, id } } });
      if (!u?.ativo) throw new Error("Conta desativada");
      return { ator: { tipo: "EQUIPE", id, tenantId, papel: u.papel } };
    }
    if (payload.tipo === "PESSOA") {
      const a = await prisma.acessoPessoa.findUnique({ where: { id } });
      if (!a || a.tenantId !== tenantId || !a.ativo) throw new Error("Conta sem acesso");
      const p = await prisma.pessoa.findUnique({ where: { tenantId_id: { tenantId, id: a.pessoaId } } });
      if (!p?.ativo) throw new Error("Pessoa inativa");
      return { ator: { tipo: "PESSOA", id: a.id, tenantId, pessoaId: a.pessoaId } };
    }
    throw new Error("Tipo inválido");
  } catch {
    throw new GraphQLError("Sessão inválida ou expirada", { extensions: { code: "UNAUTHENTICATED" } });
  }
}

export function emitirTokenPlataforma(id: number): Promise<string> {
  return assinarToken("PLATAFORMA", id, "polider-plataforma", "8h");
}


