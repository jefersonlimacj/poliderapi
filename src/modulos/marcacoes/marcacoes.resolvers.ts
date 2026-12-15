import type { Prisma, StatusMarcacao } from "../../generated/prisma/client.js";
import type { Contexto } from "../../graphql/context.js";
import { diaGabinete, exigirRecurso } from "../../graphql/gabinete.js";
import { equipe, podeGerirEtiqueta } from "../../graphql/guards.js";
import { erro, id, pagina, texto, transacaoSerializavel } from "../../graphql/helpers.js";
import { prisma } from "../../lib/prisma.js";
import { validacaoLiberaDesdobramento } from "../etiquetas/validacao-atendimento.js";

type Filtro = {
  busca?: string | null;
  pessoaId?: string | null;
  liderancaId?: string | null;
  especialidadeId?: string | null;
  status?: StatusMarcacao | null;
};
type Consulta = { filtro?: Filtro | null; limit?: number | null; offset?: number | null };
type Criacao = {
  etiquetaId?: string | null;
  pessoaId?: string | null;
  especialidadeId: string;
  tipoExame: string;
  retorno: boolean;
  dataConsulta?: string | null;
  medicoId?: string | null;
  observacao?: string | null;
};

const nomeSelecionado = { id: true, nome: true } as const;
const selecao = {
  id: true, etiquetaId: true, tipoExame: true, dataAtendimento: true, retorno: true,
  dataConsulta: true, observacao: true, status: true,
  especialidade: { select: nomeSelecionado },
  medico: { select: { ...nomeSelecionado, crmBa: true } },
  etiqueta: { select: { protocolo: true } },
  pessoa: { select: {
    ...nomeSelecionado, numeroSus: true, cpf: true, dataNascimento: true,
    telefone: true, telefoneSecundario: true, lideranca: { select: nomeSelecionado },
  } },
} satisfies Prisma.MarcacaoSelect;

function porGabinete(ator: ReturnType<typeof equipe>, filtro?: Filtro | null): Prisma.MarcacaoWhereInput {
  const busca = filtro?.busca?.trim();
  return {
    tenantId: ator.tenantId,
    ...(filtro?.status ? { status: filtro.status } : {}),
    ...(filtro?.pessoaId != null ? { pessoaId: id(filtro.pessoaId) } : {}),
    ...(filtro?.especialidadeId ? { especialidadeId: id(filtro.especialidadeId) } : {}),
    ...(ator.papel === "ASSESSOR" ? { OR: [
      { criadoPorId: ator.id },
      { etiqueta: { OR: [{ criadoPorId: ator.id }, { responsavelId: ator.id }] } },
    ] } : {}),
    pessoa: {
      ...(filtro?.liderancaId ? { liderancaId: id(filtro.liderancaId) } : {}),
      ...(busca ? { nome: { contains: texto(busca, "Busca", 150), mode: "insensitive" as const } } : {}),
    },
  };
}

function somenteData(valor: Date) {
  return valor.toISOString().slice(0, 10);
}

function dataConsultaAnterior(valor?: string | null) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor.startsWith("0000"))
    return erro("Informe a data da consulta anterior");
  const data = new Date(valor + "T00:00:00Z");
  if (!Number.isFinite(data.getTime()) || somenteData(data) !== valor || valor > diaGabinete())
    return erro("A data da consulta anterior deve ser válida e não pode estar no futuro");
  return data;
}

function apresentar(registro: Prisma.MarcacaoGetPayload<{ select: typeof selecao }>) {
  const { etiqueta, pessoa, dataAtendimento, dataConsulta, ...dados } = registro;
  return {
    ...dados, protocolo: etiqueta?.protocolo ?? null,
    dataAtendimento: dataAtendimento && somenteData(dataAtendimento),
    dataConsulta: dataConsulta && somenteData(dataConsulta),
    pessoa: { ...pessoa, dataNascimento: pessoa.dataNascimento && somenteData(pessoa.dataNascimento) },
  };
}

async function origemMarcacao(
  tx: Prisma.TransactionClient, ator: ReturnType<typeof equipe>, { etiquetaId, pessoaId }: Criacao,
) {
  const { tenantId } = ator;
  if (etiquetaId != null) {
    if (pessoaId != null) return erro("Uma marcação vinculada usa a pessoa da etiqueta de atendimento");
    const atendimento = await tx.etiquetaAtendimento.findUnique({
      where: { tenantId_etiquetaId: { tenantId, etiquetaId: id(etiquetaId) } },
      select: { etiquetaId: true, entradaEm: true, validadoEm: true, etiqueta: {
        select: { tipo: true, pessoaId: true, responsavelId: true, criadoPorId: true },
      } },
    });
    if (!atendimento || atendimento.etiqueta.tipo !== "ATENDIMENTO")
      return erro("Etiqueta de atendimento não encontrada", "NOT_FOUND");
    if (!(await validacaoLiberaDesdobramento(tx, tenantId, atendimento.validadoEm)))
      podeGerirEtiqueta(ator, atendimento.etiqueta);
    return {
      etiquetaId: atendimento.etiquetaId,
      pessoaId: atendimento.etiqueta.pessoaId,
      dataAtendimento: new Date(diaGabinete(atendimento.entradaEm) + "T00:00:00Z"),
    };
  }

  if (pessoaId == null) return erro("Selecione a pessoa da marcação");
  const pessoa = await tx.pessoa.findUnique({
    where: { tenantId_id: { tenantId, id: id(pessoaId) } }, select: { id: true, ativo: true },
  });
  if (!pessoa?.ativo) return erro("Pessoa não encontrada ou inativa", "NOT_FOUND");
  return { etiquetaId: null, pessoaId: pessoa.id, dataAtendimento: null };
}

async function listar(args: Consulta, ctx: Contexto, paginar: boolean) {
  const ator = equipe(ctx);
  await exigirRecurso(ator.tenantId, "permiteMarcacoes");
  const registros = await prisma.marcacao.findMany({
    where: porGabinete(ator, args.filtro),
    orderBy: { id: "desc" },
    select: selecao,
    ...(paginar ? pagina(args) : {}),
  });
  return registros.map(apresentar);
}

export const marcacoesResolvers = {
  Query: {
    marcacoes: (_: unknown, args: Consulta, ctx: Contexto) => listar(args, ctx, true),
    marcacoesParaExportacao: (_: unknown, args: Consulta, ctx: Contexto) => listar(args, ctx, false),
    async especialidadesMarcacao(_: unknown, __: unknown, ctx: Contexto) {
      const { tenantId } = equipe(ctx);
      await exigirRecurso(tenantId, "permiteMarcacoes");
      return prisma.especialidadeMarcacao.findMany({
        where: { tenantId }, orderBy: [{ nome: "asc" }, { id: "asc" }], select: nomeSelecionado,
      });
    },
    async medicosMarcacao(_: unknown, __: unknown, ctx: Contexto) {
      const { tenantId } = equipe(ctx);
      await exigirRecurso(tenantId, "permiteMarcacoes");
      return prisma.medico.findMany({
        where: { tenantId }, orderBy: [{ nome: "asc" }, { id: "asc" }],
        select: { ...nomeSelecionado, crmBa: true },
      });
    },
  },
  Mutation: {
    async criarEspecialidadeMarcacao(_: unknown, args: { nome: string }, ctx: Contexto) {
      const { tenantId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
      const nome = texto(args.nome.trim().replace(/\s+/g, " "), "Especialidade", 120);
      const nomeChave = texto(nome.normalize("NFD").replace(/\p{M}/gu, "").normalize().toLowerCase(), "Especialidade", 120);
      return transacaoSerializavel(async tx => {
        await exigirRecurso(tenantId, "permiteMarcacoes", tx);
        return tx.especialidadeMarcacao.create({
          data: { tenantId, nome, nomeChave }, select: nomeSelecionado,
        });
      });
    },
    async criarMedicoMarcacao(_: unknown, args: { nome: string; crmBa: string }, ctx: Contexto) {
      const { tenantId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
      const nome = texto(args.nome, "Nome do médico", 150);
      const inscricao = /^(?:CRM\s*-?\s*BA\s*:?\s*)?(\d{1,12})$/i.exec(args.crmBa.trim())?.[1];
      if (!inscricao || /^0+$/.test(inscricao)) return erro("Informe um CRM-BA numérico válido");
      const crmBa = inscricao.replace(/^0+(?=\d)/, "");
      return transacaoSerializavel(async tx => {
        await exigirRecurso(tenantId, "permiteMarcacoes", tx);
        return tx.medico.create({
          data: { tenantId, nome, crmBa }, select: { ...nomeSelecionado, crmBa: true },
        });
      });
    },
    async criarMarcacao(_: unknown, { input }: { input: Criacao }, ctx: Contexto) {
      const ator = equipe(ctx);
      const { tenantId } = ator;
      const especialidadeId = id(input.especialidadeId);
      const tipoExame = texto(input.tipoExame, "Tipo de exame", 180);
      const observacao = input.observacao?.trim() ? texto(input.observacao, "Observação", 2000) : null;
      if (input.retorno && !input.medicoId) return erro("Informe o médico da consulta anterior");
      if (!input.retorno && (input.dataConsulta || input.medicoId))
        return erro("Data da consulta anterior e médico são campos de retorno");
      const medicoId = input.retorno ? id(input.medicoId!) : null;
      const dataConsulta = input.retorno ? dataConsultaAnterior(input.dataConsulta) : null;

      return transacaoSerializavel(async tx => {
        await exigirRecurso(tenantId, "permiteMarcacoes", tx);
        const origem = await origemMarcacao(tx, ator, input);
        const registro = await tx.marcacao.create({
          data: {
            tenantId, ...origem, especialidadeId, tipoExame, observacao,
            retorno: input.retorno, medicoId, dataConsulta, criadoPorId: ator.id,
          },
          select: selecao,
        });
        return apresentar(registro);
      });
    },
    async encerrarMarcacao(_: unknown, args: { id: string; status: "CONCLUIDA" | "CANCELADA" }, ctx: Contexto) {
      const ator = equipe(ctx);
      const registroId = id(args.id);
      return transacaoSerializavel(async tx => {
        await exigirRecurso(ator.tenantId, "permiteMarcacoes", tx);
        const atual = await tx.marcacao.findFirst({
          where: { ...porGabinete(ator), id: registroId }, select: selecao,
        });
        if (!atual) return erro("Marcação não encontrada", "NOT_FOUND");
        if (atual.status === args.status) return apresentar(atual);
        if (atual.status !== "PENDENTE") return erro("Esta marcação já está encerrada", "CONFLICT");
        const registro = await tx.marcacao.update({
          where: { id: registroId, tenantId: ator.tenantId, status: "PENDENTE" },
          data: { status: args.status, encerradoPorId: ator.id, encerradoEm: new Date() },
          select: selecao,
        });
        return apresentar(registro);
      });
    },
  },
};
