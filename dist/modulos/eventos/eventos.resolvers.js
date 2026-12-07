import { prisma } from "../../lib/prisma.js";
import { equipe } from "../../graphql/guards.js";
import { exigirRecurso } from "../../graphql/gabinete.js";
import { erro, id, pagina, seguro, texto, transacaoSerializavel } from "../../graphql/helpers.js";
const excluidos = ["RECUSADO", "CANCELADO"];
function atividadesNormalizadas(atividades) {
    if (atividades.length > 100)
        return erro("Cadastre até 100 atividades por evento");
    const nomes = atividades.map(nome => texto(nome, "Nome da atividade", 180));
    if (new Set(nomes.map(nome => nome.toLowerCase())).size !== nomes.length)
        return erro("Os nomes das atividades precisam ser distintos");
    return nomes;
}
function dadosEvento(input) {
    return {
        ...(input.titulo !== undefined ? { titulo: texto(input.titulo, "Título", 180) } : {}),
        ...(input.descricao !== undefined ? { descricao: input.descricao?.trim() || null } : {}),
        ...(input.local !== undefined ? { local: input.local?.trim() ? texto(input.local, "Local", 255) : null } : {}),
        ...(input.inicioEm !== undefined ? { inicioEm: input.inicioEm } : {}),
        ...(input.fimEm !== undefined ? { fimEm: input.fimEm } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.permiteMultiplasAtividades != null ? { permiteMultiplasAtividades: input.permiteMultiplasAtividades } : {}),
    };
}
function escopo(evento, ctx) {
    const { tenantId } = equipe(ctx);
    if (tenantId !== evento.tenantId)
        return erro("Acesso negado", "FORBIDDEN");
    return { tenantId, eventoId: evento.id };
}
export const eventosResolvers = {
    Query: {
        eventos: async (_, args, ctx) => {
            const { tenantId } = equipe(ctx);
            await exigirRecurso(tenantId, "permiteEventos");
            const busca = args.busca?.trim();
            return prisma.evento.findMany({
                where: { tenantId, ...(busca ? { titulo: { contains: busca, mode: "insensitive" } } : {}) },
                ...pagina(args), orderBy: [{ inicioEm: "desc" }, { id: "desc" }],
            });
        },
        evento: async (_, { id: eventoId }, ctx) => {
            const { tenantId } = equipe(ctx);
            await exigirRecurso(tenantId, "permiteEventos");
            return prisma.evento.findUnique({ where: { tenantId_id: { tenantId, id: id(eventoId) } } });
        },
    },
    Mutation: {
        criarEvento: (_, { input }, ctx) => {
            const { tenantId, id: criadoPorId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
            if (input.fimEm && input.fimEm < input.inicioEm)
                return erro("Fim anterior ao início");
            const atividades = atividadesNormalizadas(input.atividades ?? []);
            return seguro(() => transacaoSerializavel(async (tx) => {
                await exigirRecurso(tenantId, "permiteEventos", tx);
                const evento = await tx.evento.create({ data: {
                        ...dadosEvento(input), titulo: texto(input.titulo, "Título", 180), inicioEm: input.inicioEm, tenantId, criadoPorId,
                    } });
                if (atividades.length)
                    await tx.atividadeEvento.createMany({
                        data: atividades.map(nome => ({ tenantId, eventoId: evento.id, nome })),
                    });
                return evento;
            }));
        },
        editarEvento: (_, { id: eventoId, input }, ctx) => {
            const { tenantId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
            if ([input.titulo, input.inicioEm, input.status, input.permiteMultiplasAtividades, input.atividades].some(v => v === null))
                return erro("Campos obrigatórios não podem ser nulos");
            const eid = id(eventoId), nomes = input.atividades ? atividadesNormalizadas(input.atividades) : undefined;
            const where = { tenantId_id: { tenantId, id: eid } };
            return seguro(() => transacaoSerializavel(async (tx) => {
                await exigirRecurso(tenantId, "permiteEventos", tx);
                const atual = await tx.evento.findUniqueOrThrow({ where });
                if (atual.status === "REALIZADO" || atual.status === "CANCELADO")
                    return erro("Evento já encerrado");
                const inicio = input.inicioEm ?? atual.inicioEm;
                const fim = input.fimEm === undefined ? atual.fimEm : input.fimEm;
                if (fim && fim < inicio)
                    return erro("Fim anterior ao início");
                if (input.status === "REALIZADO" && inicio > new Date())
                    return erro("Não é possível realizar evento futuro");
                if (atual.permiteMultiplasAtividades && input.permiteMultiplasAtividades === false) {
                    const [inscricaoComMultiplas] = await tx.participacaoAtividadeEvento.groupBy({
                        by: ["participacaoId"], where: { tenantId, eventoId: eid },
                        having: { atividadeId: { _count: { gt: 1 } } }, orderBy: { participacaoId: "asc" }, take: 1,
                    });
                    if (inscricaoComMultiplas)
                        return erro("Já existem inscrições com mais de uma atividade");
                }
                if (nomes) {
                    const existentes = await tx.atividadeEvento.findMany({ where: { tenantId, eventoId: eid } });
                    const removidas = existentes.filter(a => !nomes.includes(a.nome)).map(a => a.id);
                    if (removidas.length) {
                        const usada = await tx.participacaoAtividadeEvento.findFirst({
                            where: { tenantId, eventoId: eid, atividadeId: { in: removidas } },
                        });
                        if (usada)
                            return erro("Mantenha as atividades que já têm inscrições");
                        await tx.atividadeEvento.deleteMany({ where: { tenantId, eventoId: eid, id: { in: removidas } } });
                    }
                    const adicionadas = nomes.filter(nome => !existentes.some(a => a.nome === nome));
                    if (adicionadas.length)
                        await tx.atividadeEvento.createMany({
                            data: adicionadas.map(nome => ({ tenantId, eventoId: eid, nome })),
                        });
                }
                return tx.evento.update({ where, data: dadosEvento(input) });
            }));
        },
    },
    Evento: {
        atividades: (evento, _, ctx) => prisma.atividadeEvento.findMany({
            where: escopo(evento, ctx), orderBy: { id: "asc" },
        }),
        indicadores: (evento, _, ctx) => {
            const where = escopo(evento, ctx);
            return prisma.$transaction(async (tx) => {
                const estados = await tx.etiquetaParticipacao.groupBy({ by: ["status"], where, _count: { _all: true } });
                const atividades = await tx.atividadeEvento.findMany({ where });
                const marcacoes = await tx.participacaoAtividadeEvento.groupBy({
                    by: ["atividadeId", "situacao"], where: { ...where, participacao: { status: { notIn: [...excluidos] } } },
                    _count: { _all: true },
                });
                const somar = (filtro) => estados.filter(e => filtro(e.status)).reduce((total, e) => total + e._count._all, 0);
                const ranking = atividades.map(atividade => {
                    const itens = marcacoes.filter(m => m.atividadeId === atividade.id);
                    return {
                        atividade,
                        inscricoes: itens.reduce((total, m) => total + m._count._all, 0),
                        feitos: itens.find(m => m.situacao === "FEITO")?._count._all ?? 0,
                    };
                }).sort((a, b) => b.inscricoes - a.inscricoes || a.atividade.nome.localeCompare(b.atividade.nome, "pt-BR"));
                return {
                    ranking,
                    inscritos: somar(status => status !== "CANCELADO" && status !== "RECUSADO"),
                    confirmados: somar(status => ["CONFIRMADO", "PRESENTE", "AUSENTE"].includes(status)),
                    presentes: somar(status => status === "PRESENTE"),
                };
            }, { isolationLevel: "RepeatableRead" });
        },
    },
};
//# sourceMappingURL=eventos.resolvers.js.map