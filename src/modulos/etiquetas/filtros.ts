import type { Prisma } from "../../generated/prisma/client.js";
import { StatusAgendamento, StatusAtendimento, StatusParticipacao, StatusSolicitacao } from "../../generated/prisma/enums.js";
import { diaGabinete, intervaloDiaGabinete } from "../../graphql/gabinete.js";
import { erro, id, texto } from "../../graphql/helpers.js";
import { statusAbertosAtendimento, type Tipo } from "./regras.js";

export type FiltroEtiqueta = "ABERTAS" | "VENCIDAS" | "CONCLUIDAS" | "PARA_HOJE" | "AGENDA" | "AGENDA_HOJE" | "AGENDA_PROXIMA";
export type FiltrosDetalhadosEtiqueta = {
  tipo?: Tipo | null;
  criadaDe?: string | null;
  criadaAte?: string | null;
  pessoaId?: string | null;
  responsavelId?: string | null;
  status?: string | null;
  bairro?: string | null;
  liderancaId?: string | null;
};

export function intervaloDataAgenda(dia: string) {
  const data = new Date(dia + "T15:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(data.getTime()) || diaGabinete(data) !== dia)
    return erro("Informe uma data no formato AAAA-MM-DD");
  return intervaloDiaGabinete(data);
}

export function agendaNoIntervalo(inicioEm?: { gte: Date; lt?: Date }): Prisma.EtiquetaWhereInput {
  return { OR: [
    { agendamento: { inicioEm: inicioEm ?? { not: null } } },
    { participacao: inicioEm ? { evento: { inicioEm } } : { isNot: null } },
  ] };
}

function statusDisponivel<T extends string>(opcoes: Record<T, T>, status: string): status is T {
  return Object.hasOwn(opcoes, status);
}

function filtrarStatus(status: string, agora: Date): Prisma.EtiquetaWhereInput[] {
  const hoje = intervaloDiaGabinete(agora).gte;
  if (status === "EXPIRADO") return [
    { atendimento: { status: { in: statusAbertosAtendimento }, entradaEm: { lt: hoje } } },
  ];

  const alternativas: Prisma.EtiquetaWhereInput[] = [];
  if (statusDisponivel(StatusAtendimento, status)) {
    alternativas.push({ atendimento: {
      status, ...(statusAbertosAtendimento.includes(status) ? { entradaEm: { gte: hoje } } : {}),
    } });
  }
  if (statusDisponivel(StatusSolicitacao, status)) alternativas.push({ solicitacao: { status } });
  if (statusDisponivel(StatusAgendamento, status)) alternativas.push({ agendamento: { status } });
  if (statusDisponivel(StatusParticipacao, status)) alternativas.push({ participacao: { status } });
  return alternativas;
}

export function filtrosDetalhadosEtiqueta(filtros: FiltrosDetalhadosEtiqueta, agora = new Date()): Prisma.EtiquetaWhereInput {
  const inicio = filtros.criadaDe == null ? undefined : intervaloDataAgenda(filtros.criadaDe);
  const fim = filtros.criadaAte == null ? undefined : intervaloDataAgenda(filtros.criadaAte);
  if (inicio && fim && inicio.gte > fim.gte)
    return erro("A data inicial deve ser anterior ou igual à data final");

  const bairro = filtros.bairro?.trim();
  const pessoa: Prisma.PessoaWhereInput = {
    ...(bairro ? { bairro: { contains: texto(bairro, "Bairro", 100), mode: "insensitive" } } : {}),
    ...(filtros.liderancaId != null ? { liderancaId: id(filtros.liderancaId) } : {}),
  };
  return {
    ...(filtros.tipo ? { tipo: filtros.tipo } : {}),
    ...(inicio || fim ? { criadoEm: { ...(inicio ? { gte: inicio.gte } : {}), ...(fim ? { lt: fim.lt } : {}) } } : {}),
    ...(filtros.pessoaId != null ? { pessoaId: id(filtros.pessoaId) } : {}),
    ...(filtros.responsavelId != null ? { responsavelId: id(filtros.responsavelId) } : {}),
    ...(filtros.status ? { OR: filtrarStatus(filtros.status, agora) } : {}),
    ...(Object.keys(pessoa).length ? { pessoa } : {}),
  };
}

export function filtroEtiqueta(filtro: FiltroEtiqueta, agora = new Date()): Prisma.EtiquetaWhereInput {
  const hoje = intervaloDiaGabinete(agora);
  const abertas: Prisma.EtiquetaWhereInput = { OR: [
    { atendimento: { status: { in: statusAbertosAtendimento }, entradaEm: { gte: hoje.gte } } },
    { solicitacao: { status: { in: ["RECEBIDA", "EM_ANALISE", "AGUARDANDO_RESPOSTA"] } } },
    { agendamento: { status: { in: ["SOLICITADO", "AGENDADO", "CONFIRMADO"] } } },
    { participacao: { status: { in: ["INSCRITO", "CONVIDADO", "CONFIRMADO"] } } },
  ] };
  switch (filtro) {
    case "ABERTAS": return abertas;
    case "VENCIDAS": return { AND: [abertas, { solicitacao: { prazoEm: { lt: hoje.gte } } }] };
    case "PARA_HOJE": return { AND: [abertas, { OR: [
      { solicitacao: { prazoEm: hoje } }, agendaNoIntervalo(hoje),
    ] }] };
    case "AGENDA": return agendaNoIntervalo();
    case "AGENDA_HOJE": return agendaNoIntervalo(hoje);
    case "AGENDA_PROXIMA": return { AND: [abertas, agendaNoIntervalo({ gte: hoje.gte })] };
    case "CONCLUIDAS": return { OR: [
      { atendimento: { status: { in: ["ATENDIDO", "NAO_ATENDIDO", "CANCELADO"] } } },
      { solicitacao: { status: { in: ["SOLUCIONADA", "SEM_SOLUCAO", "CANCELADA"] } } },
      { agendamento: { status: { in: ["REALIZADO", "NAO_COMPARECEU", "CANCELADO"] } } },
      { participacao: { status: { in: ["RECUSADO", "PRESENTE", "AUSENTE", "CANCELADO"] } } },
    ] };
  }
}
