import { prisma } from "../lib/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import { erro } from "./helpers.js";

export async function planoDoGabinete(tenantId: number, db: Prisma.TransactionClient = prisma) {
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, include: { plano: true } });
  return tenant.plano;
}

export async function exigirRecurso(
  tenantId: number,
  recurso: "permiteAgenda" | "permiteEventos" | "permiteLiderancas" | "permiteMarcacoes",
  db: Prisma.TransactionClient = prisma,
) {
  if (!(await planoDoGabinete(tenantId, db))[recurso])
    return erro("Recurso indisponível no plano do gabinete", "FORBIDDEN");
}

export const fusoGabinete = "America/Bahia";

export function diaGabinete(data = new Date()) {
  const partes = new Intl.DateTimeFormat("en", {
    timeZone: fusoGabinete, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(data);
  const parte = (tipo: string) => partes.find(p => p.type === tipo)?.value;
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
}

export function intervaloDiaGabinete(agora = new Date()) {
  const gte = new Date(diaGabinete(agora) + "T03:00:00Z");
  const lt = new Date(gte);
  lt.setUTCDate(lt.getUTCDate() + 1);
  return { gte, lt };
}
