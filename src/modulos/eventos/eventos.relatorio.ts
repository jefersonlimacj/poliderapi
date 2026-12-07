import { prisma } from "../../lib/prisma.js";
import type { Contexto } from "../../graphql/context.js";
import { exigirRecurso } from "../../graphql/gabinete.js";
import { equipe } from "../../graphql/guards.js";
import { erro, id, pagina, seguro, transacaoSerializavel } from "../../graphql/helpers.js";
import type { Prisma, StatusParticipacao } from "../../generated/prisma/client.js";

type Grupo = "pendentes" | "confirmados" | "presentes" | "ausentes" | "cancelados";
const grupos: Record<StatusParticipacao, Grupo> = {
  INSCRITO: "pendentes", CONVIDADO: "pendentes", CONFIRMADO: "confirmados",
  PRESENTE: "presentes", AUSENTE: "ausentes", RECUSADO: "cancelados", CANCELADO: "cancelados",
};
function totaisVazios() {
  return { total: 0, pendentes: 0, confirmados: 0, presentes: 0, ausentes: 0, cancelados: 0 };
}
function somarStatus(totais: ReturnType<typeof totaisVazios>, status: StatusParticipacao, quantidade: number) {
  totais.total += quantidade;
  totais[grupos[status]] += quantidade;
}
type LinhaAtividade = { atividadeId: number; status: StatusParticipacao; quantidade: number; feitos: number };

export async function relatorioEvento(_: unknown, { id: evento }: { id: string }, ctx: Contexto) {
  const { tenantId } = equipe(ctx);
  const eventoId = id(evento);
  const where = { tenantId, eventoId };
  return prisma.$transaction(async tx => {
    await exigirRecurso(tenantId, "permiteEventos", tx);
    const registro = await tx.evento.findUnique({ where: { tenantId_id: { tenantId, id: eventoId } } });
    if (!registro) return null;
    const atividades = await tx.atividadeEvento.findMany({ where, orderBy: { id: "asc" } });
    const estados = await tx.etiquetaParticipacao.groupBy({ by: ["status"], where, _count: { _all: true } });
    const totais = totaisVazios();
    for (const estado of estados) somarStatus(totais, estado.status, estado._count._all);

    const porAtividade = new Map(atividades.map(({ id, nome, capacidade }) =>
      [id, { id, nome, capacidade, ...totaisVazios(), feitos: 0 }]));
    if (atividades.length) {
      const gruposAtividades = await tx.$queryRaw<LinhaAtividade[]>`
        SELECT vinculo."atividadeId", inscricao.status::text,
          COUNT(*)::integer AS quantidade,
          COUNT(*) FILTER (WHERE vinculo.situacao = 'FEITO' AND inscricao.status IN ('CONFIRMADO', 'PRESENTE', 'AUSENTE'))::integer AS feitos
        FROM "ParticipacaoAtividadeEvento" AS vinculo
        INNER JOIN "EtiquetaParticipacao" AS inscricao
          ON inscricao."tenantId" = vinculo."tenantId"
          AND inscricao."eventoId" = vinculo."eventoId"
          AND inscricao.id = vinculo."participacaoId"
        WHERE vinculo."tenantId" = ${tenantId} AND vinculo."eventoId" = ${eventoId}
        GROUP BY vinculo."atividadeId", inscricao.status
      `;
      for (const linha of gruposAtividades) {
        const resultado = porAtividade.get(linha.atividadeId);
        if (!resultado) continue;
        somarStatus(resultado, linha.status, linha.quantidade);
        resultado.feitos += linha.feitos;
      }
    }
    return { evento: registro, totais, atividades: [...porAtividade.values()] };
  }, { isolationLevel: "RepeatableRead" });
}

type FiltroParticipantes = {
  eventoId: string;
  busca?: string | null;
  status?: StatusParticipacao | null;
  atividadeId?: string | null;
  limit?: number | null;
  offset?: number | null;
};

export async function participantesEvento(_: unknown, args: FiltroParticipantes, ctx: Contexto) {
  const { tenantId } = equipe(ctx);
  await exigirRecurso(tenantId, "permiteEventos");
  const eventoId = id(args.eventoId);
  const texto = args.busca?.trim();
  const busca = texto ? { contains: texto, mode: "insensitive" as const } : undefined;
  const where: Prisma.EtiquetaParticipacaoWhereInput = {
    tenantId, eventoId,
    ...(args.status ? { status: args.status } : {}),
    ...(args.atividadeId != null ? { atividades: { some: { atividadeId: id(args.atividadeId) } } } : {}),
    ...(busca ? { etiqueta: { OR: [{ protocolo: busca }, { pessoa: { nome: busca } }] } } : {}),
  };
  const registros = await prisma.etiquetaParticipacao.findMany({
    where, ...pagina(args), orderBy: { etiquetaId: "desc" },
    select: {
      id: true, etiquetaId: true, status: true,
      etiqueta: { select: {
        protocolo: true, criadoEm: true,
        pessoa: { select: { id: true, nome: true, telefone: true, telefoneSecundario: true } },
      } },
      atividades: { orderBy: { atividadeId: "asc" }, select: { atividadeId: true, situacao: true } },
    },
  });
  return registros.map(({ etiqueta: { pessoa, ...etiqueta }, ...registro }) => ({
    ...registro, ...etiqueta, pessoa: { ...pessoa, nome: pessoa.nome || "Pessoa sem nome" },
  }));
}

type CapacidadeEntrada = { atividadeId: string; capacidade?: number | null };

export function definirCapacidadesEvento(_: unknown, args: { eventoId: string; atividades: CapacidadeEntrada[] }, ctx: Contexto) {
  const { tenantId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
  const eventoId = id(args.eventoId);
  const itens = args.atividades.map(({ atividadeId, capacidade }) => ({ id: id(atividadeId), capacidade: capacidade ?? null }));
  if (!itens.length || itens.length > 100 || new Set(itens.map(item => item.id)).size !== itens.length)
    return erro("Informe até 100 atividades distintas do evento");
  if (itens.some(({ capacidade }) => capacidade !== null && (!Number.isInteger(capacidade) || capacidade < 1)))
    return erro("A capacidade deve ser um número inteiro positivo");
  return seguro(() => transacaoSerializavel(async tx => {
    await exigirRecurso(tenantId, "permiteEventos", tx);
    const evento = await tx.evento.findUnique({ where: { tenantId_id: { tenantId, id: eventoId } }, select: { status: true } });
    if (!evento) return erro("Evento não encontrado", "NOT_FOUND");
    if (evento.status === "CANCELADO" || evento.status === "REALIZADO") return erro("Evento já encerrado");
    const existentes = await tx.atividadeEvento.count({ where: { tenantId, eventoId, id: { in: itens.map(item => item.id) } } });
    if (existentes !== itens.length) return erro("Atividade inválida para este evento");
    for (const item of itens) await tx.atividadeEvento.update({
      where: { tenantId_eventoId_id: { tenantId, eventoId, id: item.id } },
      data: { capacidade: item.capacidade },
    });
    return true;
  }));
}
