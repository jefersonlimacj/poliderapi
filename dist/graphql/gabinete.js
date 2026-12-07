import { prisma } from "../lib/prisma.js";
import { erro } from "./helpers.js";
export async function planoDoGabinete(tenantId, db = prisma) {
    const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, include: { plano: true } });
    return tenant.plano;
}
export async function exigirRecurso(tenantId, recurso, db = prisma) {
    if (!(await planoDoGabinete(tenantId, db))[recurso])
        return erro("Recurso indisponível no plano do gabinete", "FORBIDDEN");
}
export const fusoGabinete = "America/Bahia";
export function diaGabinete(data = new Date()) {
    const partes = new Intl.DateTimeFormat("en", {
        timeZone: fusoGabinete, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(data);
    const parte = (tipo) => partes.find(p => p.type === tipo)?.value;
    return `${parte("year")}-${parte("month")}-${parte("day")}`;
}
export function intervaloDiaGabinete(agora = new Date()) {
    const gte = new Date(diaGabinete(agora) + "T03:00:00Z");
    const lt = new Date(gte);
    lt.setUTCDate(lt.getUTCDate() + 1);
    return { gte, lt };
}
//# sourceMappingURL=gabinete.js.map