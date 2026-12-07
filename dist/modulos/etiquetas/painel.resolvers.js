import { prisma } from "../../lib/prisma.js";
import { equipe } from "../../graphql/guards.js";
import { diaGabinete, intervaloDiaGabinete, planoDoGabinete } from "../../graphql/gabinete.js";
import { pagina } from "../../graphql/helpers.js";
import { TipoEtiqueta } from "../../generated/prisma/enums.js";
import { filtroEtiqueta, intervaloDataAgenda } from "./filtros.js";
function inicioPeriodo(periodo, agora) {
    if (periodo === "TODOS")
        return undefined;
    if (periodo === "MES")
        return intervaloDataAgenda(diaGabinete(agora).slice(0, 7) + "-01").gte;
    const inicio = intervaloDiaGabinete(agora).gte;
    inicio.setUTCDate(inicio.getUTCDate() - 6);
    return inicio;
}
export const painelQueries = {
    indicadoresGabinete: (_, { periodo }, ctx) => {
        const { tenantId } = equipe(ctx);
        const agora = new Date(), inicio = inicioPeriodo(periodo, agora);
        const noPeriodo = inicio ? { criadoEm: { gte: inicio } } : {};
        return prisma.$transaction(async (tx) => {
            const plano = await planoDoGabinete(tenantId, tx);
            const tipos = ["SOLICITACAO"];
            if (plano.limiteAtendimentosMensais !== 0)
                tipos.push("ATENDIMENTO");
            if (plano.permiteAgenda)
                tipos.push("AGENDAMENTO");
            if (plano.permiteEventos)
                tipos.push("PARTICIPACAO");
            const tenant = { tenantId, tipo: { in: tipos } };
            const filtroAbertas = filtroEtiqueta("ABERTAS", agora);
            const filtroVencidas = filtroEtiqueta("VENCIDAS", agora);
            const filtroConcluidas = filtroEtiqueta("CONCLUIDAS", agora);
            const filtroHoje = filtroEtiqueta("PARA_HOJE", agora);
            const base = { ...tenant, ...noPeriodo };
            const [pessoas, etiquetasAbertas, etiquetasVencidas, etiquetasConcluidas, concluintes, pendentes, vencidas, paraHoje, totais] = await Promise.all([
                tx.pessoa.count({ where: { tenantId, ...noPeriodo } }),
                tx.etiqueta.count({ where: { ...base, ...filtroAbertas } }),
                tx.etiqueta.count({ where: { ...base, ...filtroVencidas } }),
                tx.etiqueta.count({ where: { ...base, ...filtroConcluidas } }),
                tx.etiqueta.groupBy({ by: ["pessoaId"], where: { ...base, ...filtroConcluidas } }),
                tx.etiqueta.count({ where: { ...tenant, ...filtroAbertas } }),
                tx.etiqueta.count({ where: { ...tenant, ...filtroVencidas } }),
                tx.etiqueta.count({ where: { ...tenant, ...filtroHoje } }),
                tx.etiqueta.groupBy({ by: ["tipo"], where: base, _count: { _all: true } }),
            ]);
            return {
                pessoas, etiquetasAbertas, etiquetasVencidas, etiquetasConcluidas, pessoasComConclusoes: concluintes.length,
                pendentes, vencidas, paraHoje,
                porNatureza: Object.values(TipoEtiqueta).map(tipo => ({ tipo, total: totais.find(r => r.tipo === tipo)?._count._all ?? 0 })),
            };
        }, { isolationLevel: "RepeatableRead" });
    },
    movimentacoesRecentes: async (_, args, ctx) => {
        const { tenantId } = equipe(ctx);
        const historicos = await prisma.historicoEtiqueta.findMany({
            where: { tenantId }, ...pagina(args), orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
            include: {
                etiqueta: { select: { titulo: true, protocolo: true, tipo: true } },
                usuarioAutor: { select: { nome: true } }, pessoaAutora: { select: { nome: true } },
            },
        });
        return historicos.map(h => ({
            id: h.id, etiquetaId: h.etiquetaId, ...h.etiqueta, movimentacao: h.movimentacao,
            autor: h.usuarioAutor?.nome ?? h.pessoaAutora?.nome ?? null, statusNovo: h.statusNovo, criadoEm: h.criadoEm,
        }));
    },
};
//# sourceMappingURL=painel.resolvers.js.map