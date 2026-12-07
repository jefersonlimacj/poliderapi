import { intervaloMensalUtc } from "../../graphql/helpers.js";
import { prisma } from "../../lib/prisma.js";

function totaisPorGabinete(grupos: { tenantId: number; _count: { _all: number } }[]) {
  return new Map(grupos.map(({ tenantId, _count }) => [tenantId, _count._all]));
}

export async function listarGabinetesComUso(where: { criadoPorId?: number }, paginacao: { take: number; skip: number }) {
  const gabinetes = await prisma.tenant.findMany({
    where,
    ...paginacao,
    orderBy: { id: "desc" },
    include: { plano: true, licenca: true },
  });
  if (!gabinetes.length) return [];

  const filtro = { tenantId: { in: gabinetes.map(gabinete => gabinete.id) } };
  const _count = { _all: true } as const;
  const [usuarios, pessoas, atendimentos, etiquetas, marcacoes] = await Promise.all([
    prisma.usuarioTenant.groupBy({ by: ["tenantId", "ativo"], where: filtro, _count }),
    prisma.pessoa.groupBy({ by: ["tenantId"], where: { ...filtro, ativo: true }, _count }),
    prisma.etiquetaAtendimento.groupBy({
      by: ["tenantId"], where: { ...filtro, entradaEm: intervaloMensalUtc() }, _count,
    }),
    prisma.etiqueta.groupBy({ by: ["tenantId"], where: filtro, _count }),
    prisma.marcacao.groupBy({ by: ["tenantId"], where: filtro, _count }),
  ]);

  const usuariosAtivos = totaisPorGabinete(usuarios.filter(grupo => grupo.ativo));
  const usuariosInativos = totaisPorGabinete(usuarios.filter(grupo => !grupo.ativo));
  const pessoasAtivas = totaisPorGabinete(pessoas);
  const atendimentosNoMes = totaisPorGabinete(atendimentos);
  const etiquetasEmitidas = totaisPorGabinete(etiquetas);
  const marcacoesRegistradas = totaisPorGabinete(marcacoes);

  return gabinetes.map(gabinete => {
    const id = gabinete.id;
    const ativos = usuariosAtivos.get(id) ?? 0;
    return {
      gabinete,
      uso: {
        usuariosAtivos: ativos,
        usuariosCadastrados: ativos + (usuariosInativos.get(id) ?? 0),
        pessoasAtivas: pessoasAtivas.get(id) ?? 0,
        atendimentosNoMes: atendimentosNoMes.get(id) ?? 0,
        etiquetasEmitidas: etiquetasEmitidas.get(id) ?? 0,
        marcacoesRegistradas: marcacoesRegistradas.get(id) ?? 0,
      },
    };
  });
}
