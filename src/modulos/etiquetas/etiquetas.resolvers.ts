import { Prisma } from "../../generated/prisma/client.js";
import type { StatusAtendimento, StatusSolicitacao, StatusAgendamento, StatusParticipacao, SituacaoAtividadeEvento } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { equipe, pessoa as pessoaGuard, podeGerirEtiqueta } from "../../graphql/guards.js";
import { diaGabinete, exigirRecurso, intervaloDiaGabinete, planoDoGabinete } from "../../graphql/gabinete.js";
import type { Contexto } from "../../graphql/context.js";
import { licencaValida } from "../../graphql/context.js";
import { erro, id, intervaloMensalUtc, pagina, seguro, texto, transacaoSerializavel } from "../../graphql/helpers.js";
import { statusAbertosAtendimento, validarTransicao, type Tipo } from "./regras.js";
import { agendaNoIntervalo, filtroEtiqueta, filtrosDetalhadosEtiqueta, intervaloDataAgenda, type FiltroEtiqueta, type FiltrosDetalhadosEtiqueta } from "./filtros.js";
import { painelQueries } from "./painel.resolvers.js";
import { validacaoLiberaDesdobramento } from "./validacao-atendimento.js";

type AtorEquipe=Extract<NonNullable<Contexto["ator"]>,{tipo:"EQUIPE"}>;
type Dados={pessoaId:string;titulo?:string|null;descricao?:string|null;responsavelId?:string|null;etiquetaOrigemId?:string|null};
const titulosPorTipo: Record<Tipo, string> = {
  ATENDIMENTO: "Atendimento",
  SOLICITACAO: "Solicitação",
  AGENDAMENTO: "Agendamento",
  PARTICIPACAO: "Participação",
};
type DadosValidados={tenantId:number;pessoaId:number;tipo:Tipo;titulo:string;descricao:string|null;criadoPorId:number|null;responsavelId:number|null;etiquetaOrigemId:number|null;origemRegistro:"EQUIPE"|"PESSOA"};

type Transacao=Prisma.TransactionClient;
const observacaoValidacaoAtendimento = "Atendimento validado pelo líder.";

async function carregarHistoricos(tenantId: number, etiquetaId: number) {
  const historicos = await prisma.historicoEtiqueta.findMany({
    where: { tenantId, etiquetaId }, orderBy: [{ criadoEm: "asc" }, { id: "asc" }], take: 1000,
    include: { usuarioAutor: { select: { nome: true } }, pessoaAutora: { select: { nome: true } } },
  });
  const idsResponsaveis = new Map(historicos.flatMap(historico => {
    if (historico.movimentacao !== "ATRIBUICAO") return [];
    const legado = /^Responsável alterado para ([1-9]\d{0,9})$/.exec(historico.observacao ?? "");
    const responsavelId = Number(legado?.[1]);
    return responsavelId <= 2147483647 ? [[historico.id, responsavelId] as const] : [];
  }));
  const responsaveis = idsResponsaveis.size ? await prisma.usuarioTenant.findMany({
    where: { tenantId, id: { in: [...new Set(idsResponsaveis.values())] } },
    select: { id: true, nome: true },
  }) : [];
  const nomes = new Map(responsaveis.map(({ id, nome }) => [id, nome]));
  return historicos.map(historico => {
    const responsavelId = idsResponsaveis.get(historico.id);
    const nome = responsavelId === undefined ? undefined : nomes.get(responsavelId);
    return {
      ...historico,
      autor: historico.usuarioAutor?.nome ?? historico.pessoaAutora?.nome ?? null,
      observacao: responsavelId === undefined ? historico.observacao :
        nome ? `Responsável alterado para ${nome}` : "Responsável alterado",
    };
  });
}

function normalizarCanal(valor: string) {
  const nome = texto(valor.trim().replace(/\s+/g, " ").normalize(), "Canal", 60);
  const nomeChave = texto(nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(), "Canal", 60);
  return { nome, nomeChave };
}

function idsDeAtividades(atividades: string[]) {
  const ids = atividades.map(id);
  if (ids.length > 100 || new Set(ids).size !== ids.length)
    return erro("Informe até 100 atividades distintas");
  return ids;
}

async function validarAtividadesDoEvento(
  tx: Transacao, evento: { tenantId: number; id: number; permiteMultiplasAtividades: boolean }, ids: number[],
) {
  const opcoes = await tx.atividadeEvento.findMany({ where: { tenantId: evento.tenantId, eventoId: evento.id }, select: { id: true } });
  if ((opcoes.length && !ids.length) || (!evento.permiteMultiplasAtividades && ids.length > 1))
    return erro("Selecione atividades de acordo com o limite do evento");
  const permitidas = new Set(opcoes.map(opcao => opcao.id));
  if (ids.some(atividadeId => !permitidas.has(atividadeId))) return erro("Atividade inválida para este evento");
}

function primeiroAtendimentoPendente(tx: Transacao, tenantId: number, entradaEm: ReturnType<typeof intervaloDiaGabinete>) {
  return tx.etiquetaAtendimento.findFirst({
    where: { tenantId, entradaEm, status: { in: statusAbertosAtendimento } },
    orderBy: [{ entradaEm: "asc" }, { etiquetaId: "asc" }],
  });
}

async function posicoesDaFila(
  tx: Transacao, tenantId: number, entradaEm: ReturnType<typeof intervaloDiaGabinete>, etiquetaIds: number[],
) {
  const linhas = await tx.$queryRaw<{ posicao: number }[]>`
    SELECT posicao FROM (
      SELECT "etiquetaId", row_number() OVER (ORDER BY "entradaEm", "etiquetaId")::integer AS posicao
      FROM "EtiquetaAtendimento"
      WHERE "tenantId" = ${tenantId} AND "entradaEm" >= ${entradaEm.gte} AND "entradaEm" < ${entradaEm.lt}
    ) AS fila
    WHERE "etiquetaId" IN (${Prisma.join(etiquetaIds)})
    ORDER BY posicao
  `;
  return linhas.map(linha => linha.posicao);
}

async function dadosBase(tx:Transacao, ator:{tenantId:number;id:number;papel?:AtorEquipe["papel"];tipo:"EQUIPE"|"PESSOA";pessoaId?:number}, dados:Dados,tipo:Tipo):Promise<DadosValidados> {
  const pid=id(dados.pessoaId),tid=ator.tenantId;
  if (ator.tipo==="PESSOA" && ator.pessoaId!==pid) return erro("Pessoa não autorizada", "FORBIDDEN");
  const p=await tx.pessoa.findUnique({where:{tenantId_id:{tenantId:tid,id:pid}}});
  if (!p?.ativo) return erro("Pessoa não encontrada ou inativa", "NOT_FOUND");
  if (ator.tipo === "EQUIPE" && p.liderancaId === null && (await planoDoGabinete(tid, tx)).exigeLideranca)
    return erro("Vincule uma liderança à pessoa antes de criar a etiqueta");
  const responsavelId=dados.responsavelId?id(dados.responsavelId):ator.tipo==="EQUIPE"?ator.id:null;
  if (ator.tipo==="EQUIPE" && ator.papel==="ASSESSOR" && responsavelId!==ator.id) return erro("Assessor não pode atribuir outro responsável", "FORBIDDEN");
  if (responsavelId!==null) {
    const r=await tx.usuarioTenant.findUnique({where:{tenantId_id:{tenantId:tid,id:responsavelId}}});
    if (!r?.ativo) return erro("Responsável inválido", "BAD_USER_INPUT");
  }
  const etiquetaOrigemId=dados.etiquetaOrigemId?id(dados.etiquetaOrigemId):null;
  let liberadoPelaValidacao = false;
  if (etiquetaOrigemId!==null) {
    const o=await tx.etiqueta.findUnique({
      where:{tenantId_pessoaId_id:{tenantId:tid,pessoaId:pid,id:etiquetaOrigemId}},
      select:{tipo:true, atendimento:{select:{validadoEm:true}}},
    });
    if (!o) return erro("Etiqueta de origem precisa pertencer à mesma pessoa e tenant");
    if (o.tipo === "ATENDIMENTO" && tipo !== "ATENDIMENTO")
      liberadoPelaValidacao = await validacaoLiberaDesdobramento(tx, tid, o.atendimento?.validadoEm);
  }
  if (ator.papel === "ASSESSOR" && (tipo === "AGENDAMENTO" || tipo === "PARTICIPACAO") && !liberadoPelaValidacao)
    return erro("Permissão insuficiente", "FORBIDDEN");
  return {tenantId:tid,pessoaId:pid,tipo,titulo:texto(dados.titulo?.trim() || titulosPorTipo[tipo],"Título",180),descricao:dados.descricao??null,
    criadoPorId:ator.tipo==="EQUIPE"?ator.id:null,responsavelId,etiquetaOrigemId,
    origemRegistro:ator.tipo};
}
async function inserirBase(tx:Transacao, base:DadosValidados,origem:"EQUIPE"|"PESSOA",statusInicial:string,autorId:number) {
  const criadoEm = new Date();
  const ano = Number(diaGabinete(criadoEm).slice(0, 4));
  const sequencia = await tx.sequenciaProtocolo.upsert({
    where: { tenantId_ano: { tenantId: base.tenantId, ano } },
    create: { tenantId: base.tenantId, ano, ultimoNumero: 1 },
    update: { ultimoNumero: { increment: 1 } },
  });
  const protocolo = `${ano}-${String(sequencia.ultimoNumero).padStart(6, "0")}`;
  const e = await tx.etiqueta.create({ data: { ...base, criadoEm, protocolo } });
  await tx.historicoEtiqueta.create({data:{tenantId:base.tenantId,etiquetaId:e.id,movimentacao:"CRIACAO",origem,
    statusNovo:statusInicial,...(origem==="EQUIPE"?{usuarioAutorId:autorId}:{pessoaAutoraId:autorId})}});
  if (origem === "EQUIPE" && base.etiquetaOrigemId !== null) {
    await tx.historicoEtiqueta.create({data:{
      tenantId: base.tenantId, etiquetaId: base.etiquetaOrigemId, movimentacao: "ALTERACAO_DADOS",
      origem, usuarioAutorId: autorId, observacao: `Etiqueta vinculada: ${e.protocolo} · ${e.titulo}`,
    }});
  }
  return e;
}
async function validarAgenda(tx:Transacao,tenantId:number){
  return exigirRecurso(tenantId, "permiteAgenda", tx);
}
async function detalhes(tx:Transacao,tenantId:number,etiquetaId:number,tipo:Tipo):Promise<{status:string;inicioEm?:Date|null;pessoaId?:number;eventoId?:number}> {
  const w={tenantId_etiquetaId:{tenantId,etiquetaId}};
  switch(tipo){
    case "ATENDIMENTO":return tx.etiquetaAtendimento.findUniqueOrThrow({where:w});
    case "SOLICITACAO":return tx.etiquetaSolicitacao.findUniqueOrThrow({where:w});
    case "AGENDAMENTO":return tx.etiquetaAgendamento.findUniqueOrThrow({where:w});
    case "PARTICIPACAO":return tx.etiquetaParticipacao.findFirstOrThrow({where:{tenantId,etiquetaId}});
  }
}
async function mudarStatus(tx:Transacao, e:{id:number;tenantId:number;tipo:Tipo}, novo:string, autor:{origem:"EQUIPE"|"PESSOA";id:number},observacao?:string|null){
  const atual=await detalhes(tx,e.tenantId,e.id,e.tipo);
  validarTransicao(e.tipo,atual.status,novo);
  const w={tenantId_etiquetaId:{tenantId:e.tenantId,etiquetaId:e.id}},agora=new Date();
  switch(e.tipo){
    case "ATENDIMENTO":
      if (["EM_ATENDIMENTO", "ATENDIDO"].includes(novo)) {
        const intervalo = intervaloDiaGabinete(agora);
        const primeiro = await primeiroAtendimentoPendente(tx, e.tenantId, intervalo);
        if (primeiro?.etiquetaId !== e.id) return erro("Somente o atendimento da vez na fila de hoje pode avançar");
      }
      await tx.etiquetaAtendimento.update({where:w,data:{status:novo as StatusAtendimento,
        ...(novo==="EM_ATENDIMENTO"?{iniciadoEm:agora}:{}),
        ...(novo==="ATENDIDO"?{atendidoEm:agora}:{})}});break;
    case "SOLICITACAO":
      await tx.etiquetaSolicitacao.update({where:w,data:{status:novo as StatusSolicitacao,
        ...(novo==="SOLUCIONADA"||novo==="SEM_SOLUCAO"||novo==="CANCELADA"?{finalizadaEm:agora}:{}),
        ...(novo==="AGUARDANDO_RESPOSTA"?{respondidaEm:null}:{})}});break;
    case "AGENDAMENTO":
      if (["AGENDADO","CONFIRMADO","REALIZADO"].includes(novo) && !atual.inicioEm)
        return erro("Informe a data do agendamento antes de avançar");
      await tx.etiquetaAgendamento.update({where:w,data:{status:novo as StatusAgendamento,
        ...(novo==="CONFIRMADO"?{confirmadoEm:agora}:{}),
        ...(novo==="REALIZADO"?{realizadoEm:agora}:{})}});break;
    case "PARTICIPACAO":
      if (!atual.pessoaId || !atual.eventoId) return erro("Participação sem vínculo completo", "INTERNAL_SERVER_ERROR");
      if (["CONFIRMADO", "PRESENTE", "AUSENTE"].includes(novo)) {
        const evento = await tx.evento.findUniqueOrThrow({ where: { tenantId_id: { tenantId: e.tenantId, id: atual.eventoId } } });
        if (evento.status === "CANCELADO") return erro("Evento cancelado");
        if (novo === "AUSENTE" && evento.status !== "REALIZADO" && (!evento.fimEm || evento.fimEm > agora))
          return erro("A ausência pode ser registrada após o encerramento do evento.");
      }
      if (novo === "PRESENTE") {
        const pendente = await tx.participacaoAtividadeEvento.findFirst({
          where: {
            tenantId: e.tenantId, situacao: null, atividade: { evento: { permiteMultiplasAtividades: true } },
            participacao: { etiquetaId: e.id },
          },
        });
        if (pendente) return erro("Registre o resultado de cada atividade antes de confirmar a presença");
      }
      await tx.etiquetaParticipacao.update({where:{tenantId_pessoaId_etiquetaId:{tenantId:e.tenantId,pessoaId:atual.pessoaId,etiquetaId:e.id}},data:{
        status:novo as StatusParticipacao,
        ...(novo==="CONFIRMADO"?{confirmadoEm:agora,confirmadoPor:autor.origem}:{}),
        ...(novo==="PRESENTE"?{presencaRegistradaEm:agora}:{}),
      }});break;
  }
  await tx.historicoEtiqueta.create({data:{tenantId:e.tenantId,etiquetaId:e.id,
    movimentacao:novo==="CANCELADO"||novo==="CANCELADA"?"CANCELAMENTO":"ALTERACAO_STATUS",
    origem:autor.origem,statusAnterior:atual.status,statusNovo:novo,observacao:observacao??null,
    ...(autor.origem==="EQUIPE"?{usuarioAutorId:autor.id}:{pessoaAutoraId:autor.id})}});
}
async function doProjecao(tenantId:number,pessoaId:number,limit:number,offset:number){
  const rows=await prisma.etiqueta.findMany({where:{tenantId,pessoaId},...pagina({limit,offset}),orderBy:{criadoEm:"desc"},
    include:{atendimento:true,solicitacao:true,agendamento:true,participacao:{include:{evento:true}}}});
  return rows.map(r=>({id:r.id,tipo:r.tipo,titulo:r.titulo,criadoEm:r.criadoEm,
    status:r.atendimento?.status??r.solicitacao?.status??r.agendamento?.status??r.participacao?.status??"INDEFINIDO",
    inicioEm:r.agendamento?.inicioEm??r.participacao?.evento.inicioEm??null,
    eventoTitulo:r.participacao?.evento.titulo??null}));
}

export const etiquetasResolvers={
  Query:{
    painelPublicoFila: async (_: unknown, { slug }: { slug: string }) => {
      const identificador = slug.trim().toLowerCase();
      if (!identificador || identificador.length > 100) return null;
      const gabinete = await prisma.tenant.findUnique({
        where: { slug: identificador },
        select: {
          id: true, nome: true, status: true,
          bipFila: true, vozFila: true, fraseFila: true, videoFilaAtivo: true, videoFilaId: true,
          licenca: { select: { status: true, inicioEm: true, expiraEm: true } },
          plano: { select: { limiteAtendimentosMensais: true } },
        },
      });
      if (!gabinete || !licencaValida(gabinete) || gabinete.plano.limiteAtendimentosMensais === 0) return null;
      const agora = new Date();
      const vez = await primeiroAtendimentoPendente(prisma, gabinete.id, intervaloDiaGabinete(agora));
      const etiqueta = vez ? await prisma.etiqueta.findUnique({
        where: { tenantId_id: { tenantId: gabinete.id, id: vez.etiquetaId } },
        select: { protocolo: true, pessoa: { select: { nome: true } } },
      }) : null;
      return {
        bipFila: gabinete.bipFila, vozFila: gabinete.vozFila, fraseFila: gabinete.fraseFila,
        videoFilaAtivo: gabinete.videoFilaAtivo, videoFilaId: gabinete.videoFilaAtivo ? gabinete.videoFilaId : null,
        gabinete: gabinete.nome, dia: diaGabinete(agora),
        protocoloAtual: etiqueta?.protocolo ?? null, nomeAtual: etiqueta?.pessoa.nome ?? null,
      };
    },
    canaisAtendimento: (_: unknown, __: unknown, ctx: Contexto) => {
      const { tenantId } = equipe(ctx);
      return prisma.canalAtendimento.findMany({
        where: { tenantId }, orderBy: { nome: "asc" }, select: { id: true, nome: true },
      });
    },
    ...painelQueries,
    etiquetas: async (_: unknown, args: {
      pessoaId?: string; tipo?: Tipo; eventoId?: string; busca?: string; filtro?: FiltroEtiqueta; diaAgenda?: string;
      filtros?: FiltrosDetalhadosEtiqueta | null; limit?: number; offset?: number;
    }, ctx: Contexto) => {
      const a=equipe(ctx);
      const agora = new Date();
      const busca = args.busca?.trim();
      const contem = { contains: busca ?? "", mode: "insensitive" } as const;
      const filtros: Prisma.EtiquetaWhereInput[] = [];
      if (args.filtro) filtros.push(filtroEtiqueta(args.filtro, agora));
      if (args.diaAgenda != null) filtros.push(agendaNoIntervalo(intervaloDataAgenda(args.diaAgenda)));
      if (args.filtros?.liderancaId != null) await exigirRecurso(a.tenantId, "permiteLiderancas");
      if (args.filtros) filtros.push(filtrosDetalhadosEtiqueta(args.filtros, agora));
      return prisma.etiqueta.findMany({
        where: {
          tenantId: a.tenantId,
          ...(args.pessoaId != null ? { pessoaId: id(args.pessoaId) } : {}),
          ...(args.tipo ? { tipo: args.tipo } : {}),
          ...(args.eventoId != null ? { participacao: { eventoId: id(args.eventoId) } } : {}),
          ...(busca ? { OR: [{ titulo: contem }, { protocolo: contem }, { pessoa: { nome: contem } }] } : {}),
          AND: filtros,
        },
        ...pagina(args), orderBy: { id: "desc" },
      });
    },
    opcoesResponsavelEtiqueta: (_: unknown, args: { busca?: string; limit?: number; offset?: number }, ctx: Contexto) => {
      const { tenantId } = equipe(ctx);
      const busca = args.busca?.trim();
      return prisma.usuarioTenant.findMany({
        where: { tenantId, ...(busca ? { nome: { contains: busca, mode: "insensitive" } } : {}) },
        select: { id: true, nome: true },
        orderBy: [{ nome: "asc" }, { id: "asc" }],
        ...pagina(args),
      });
    },
    totalPessoasNaFilaHoje: async (_: unknown, __: unknown, ctx: Contexto) => {
      const { tenantId } = equipe(ctx);
      const plano = await planoDoGabinete(tenantId);
      if (plano.limiteAtendimentosMensais === 0) return 0;

      const { gte, lt } = intervaloDiaGabinete();
      const [resultado] = await prisma.$queryRaw<{ total: number }[]>`
        SELECT COUNT(DISTINCT e."pessoaId")::integer AS total
        FROM "EtiquetaAtendimento" a
        JOIN "Etiqueta" e ON e."tenantId" = a."tenantId" AND e.id = a."etiquetaId"
        WHERE a."tenantId" = ${tenantId} AND a.status = 'RECEBIDO'
          AND a."entradaEm" >= ${gte} AND a."entradaEm" < ${lt}
      `;
      return resultado?.total ?? 0;
    },
    filaAtendimentoHoje: (_: unknown, args: {
      filtros?: FiltrosDetalhadosEtiqueta | null; limit?: number; offset?: number;
    }, ctx: Contexto) => {
      const {tenantId} = equipe(ctx);
      const agora = new Date();
      const entradaEm = intervaloDiaGabinete(agora);
      const paginacao = pagina(args);
      const etiqueta = args.filtros ? filtrosDetalhadosEtiqueta(args.filtros, agora) : {};
      const filtrada = Object.keys(etiqueta).length > 0;
      return prisma.$transaction(async tx => {
        const plano = await planoDoGabinete(tenantId, tx);
        if (plano.limiteAtendimentosMensais === 0) return erro("Atendimento indisponível no plano", "FORBIDDEN");
        if (args.filtros?.liderancaId != null && !plano.permiteLiderancas)
          return erro("Recurso indisponível no plano do gabinete", "FORBIDDEN");
        const where = { tenantId, entradaEm, ...(filtrada ? { etiqueta } : {}) };
        const total = await tx.etiquetaAtendimento.count({ where });
        const itens = await tx.etiquetaAtendimento.findMany({
          where, ...paginacao, include: { etiqueta: true }, orderBy: [{ entradaEm: "asc" }, { etiquetaId: "asc" }],
        });
        const vez = await primeiroAtendimentoPendente(tx, tenantId, entradaEm);
        const vezAtual = vez ? await tx.etiqueta.findUnique({ where: { tenantId_id: { tenantId, id: vez.etiquetaId } } }) : null;
        const posicoes = filtrada && itens.length
          ? await posicoesDaFila(tx, tenantId, entradaEm, itens.map(item => item.etiquetaId))
          : itens.map((_, indice) => paginacao.skip + indice + 1);
        return { dia: diaGabinete(agora), total, vezAtual, atendimentos: itens.map(item => item.etiqueta), posicoes };
      }, { isolationLevel: "RepeatableRead" });
    },
    etiqueta:(_:unknown,{id:etiquetaId}:{id:string},ctx:Contexto)=>{
      const a=equipe(ctx);
      return prisma.etiqueta.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(etiquetaId)}}});
    },
    historicoEtiqueta:async (_:unknown,{etiquetaId}:{etiquetaId:string},ctx:Contexto)=>{
      const a=equipe(ctx),eid=id(etiquetaId);
      const e=await prisma.etiqueta.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:eid}}});
      if (!e) return erro("Etiqueta não encontrada", "NOT_FOUND");
      return carregarHistoricos(a.tenantId, eid);
    },
    minhasEtiquetas:(_:unknown,args:{limit?:number;offset?:number},ctx:Contexto)=>{
      const a=pessoaGuard(ctx);const p=pagina(args);
      return doProjecao(a.tenantId,a.pessoaId,p.take,p.skip);
    },
  },
  Mutation:{
    definirExigenciaValidacaoAtendimento: (_: unknown, { exigir }: { exigir: boolean }, ctx: Contexto) => {
      const { tenantId } = equipe(ctx, ["LIDER"]);
      return prisma.tenant.update({ where: { id: tenantId }, data: { exigeValidacaoAtendimento: exigir } });
    },
    validarAtendimento: (_: unknown, { etiquetaId }: { etiquetaId: string }, ctx: Contexto) => {
      const { tenantId, id: usuarioAutorId } = equipe(ctx, ["LIDER"]);
      const eid = id(etiquetaId);
      return seguro(() => transacaoSerializavel(async tx => {
        const etiqueta = await tx.etiqueta.findUnique({ where: { tenantId_id: { tenantId, id: eid } } });
        if (etiqueta?.tipo !== "ATENDIMENTO") return erro("Etiqueta de atendimento não encontrada", "NOT_FOUND");
        const validacao = await tx.etiquetaAtendimento.updateMany({
          where: { tenantId, etiquetaId: eid, validadoEm: null }, data: { validadoEm: new Date() },
        });
        if (validacao.count) await tx.historicoEtiqueta.create({ data: {
          tenantId, etiquetaId: eid, usuarioAutorId, origem: "EQUIPE",
          movimentacao: "ALTERACAO_DADOS", observacao: observacaoValidacaoAtendimento,
        } });
        return etiqueta;
      }));
    },
    criarCanalAtendimento: (_: unknown, { nome }: { nome: string }, ctx: Contexto) => {
      const { tenantId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
      return seguro(() => prisma.canalAtendimento.create({
        data: { tenantId, ...normalizarCanal(nome) }, select: { id: true, nome: true },
      }));
    },
    criarEtiquetaAtendimento:(_:unknown,{input}:{input:{dados:Dados;canal?:string|null}},ctx:Contexto)=>{
      const a=equipe(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const t=await tx.tenant.findUniqueOrThrow({where:{id:a.tenantId},include:{plano:true}});
        if(t.plano.limiteAtendimentosMensais!==null &&
          await tx.etiquetaAtendimento.count({where:{tenantId:a.tenantId,entradaEm:intervaloMensalUtc()}})>=t.plano.limiteAtendimentosMensais)
          return erro("Limite mensal de atendimentos atingido", "FORBIDDEN");
        const canal = input.canal == null ? null : await tx.canalAtendimento.findUnique({
          where: { tenantId_nomeChave: { tenantId: a.tenantId, nomeChave: normalizarCanal(input.canal).nomeChave } },
          select: { nome: true },
        });
        if (input.canal != null && !canal) return erro("Selecione um canal cadastrado neste gabinete.");
        const base=await dadosBase(tx,a,input.dados,"ATENDIMENTO");
        const e=await inserirBase(tx,base,"EQUIPE","RECEBIDO",a.id);
        await tx.etiquetaAtendimento.create({data:{tenantId:a.tenantId,etiquetaId:e.id,entradaEm:e.criadoEm,canal:canal?.nome??null}});
        return e;
      }));
    },
    criarEtiquetaSolicitacao:(_:unknown,{input}:{input:{dados:Dados;prazoEm?:Date|null;encaminhamento?:string|null}},ctx:Contexto)=>{
      const a=equipe(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const base=await dadosBase(tx,a,input.dados,"SOLICITACAO");
        const e=await inserirBase(tx,base,"EQUIPE","RECEBIDA",a.id);
        await tx.etiquetaSolicitacao.create({data:{tenantId:a.tenantId,etiquetaId:e.id,prazoEm:input.prazoEm??null,encaminhamento:input.encaminhamento??null}});
        return e;
      }));
    },
    criarEtiquetaAgendamento:(_:unknown,{input}:{input:{dados:Dados;inicioEm?:Date|null;fimEm?:Date|null;local?:string|null}},ctx:Contexto)=>{
      const a=equipe(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        await validarAgenda(tx,a.tenantId);
        if (input.inicioEm && input.fimEm && input.fimEm<input.inicioEm) return erro("Fim anterior ao início");
        const base=await dadosBase(tx,a,input.dados,"AGENDAMENTO");
        const e=await inserirBase(tx,base,"EQUIPE","SOLICITADO",a.id);
        await tx.etiquetaAgendamento.create({data:{tenantId:a.tenantId,etiquetaId:e.id,
          inicioEm:input.inicioEm??null,fimEm:input.fimEm??null,local:input.local??null}});
        return e;
      }));
    },
    criarEtiquetaParticipacao:(_:unknown,{input}:{input:{dados:Dados;eventoId:string;atividadeIds?:string[]}},ctx:Contexto)=>{
      const a=equipe(ctx);
      const atividadeIds = idsDeAtividades(input.atividadeIds ?? []);
      return seguro(()=>transacaoSerializavel(async tx=>{
        await exigirRecurso(a.tenantId,"permiteEventos",tx);
        const evento=await tx.evento.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(input.eventoId)}}});
        if(!evento||evento.status==="CANCELADO"||evento.status==="REALIZADO") return erro("Evento indisponível");
        const base=await dadosBase(tx,a,input.dados,"PARTICIPACAO");
        const existente=await tx.etiquetaParticipacao.findUnique({where:{tenantId_eventoId_pessoaId:{tenantId:a.tenantId,eventoId:evento.id,pessoaId:base.pessoaId}}});
        if (existente) return erro("Pessoa já vinculada ao evento", "CONFLICT");
        await validarAtividadesDoEvento(tx, evento, atividadeIds);
        const e=await inserirBase(tx,base,"EQUIPE","INSCRITO",a.id);
        const inscricao = await tx.etiquetaParticipacao.create({data:{tenantId:a.tenantId,pessoaId:base.pessoaId,etiquetaId:e.id,eventoId:evento.id}});
        if (atividadeIds.length) await tx.participacaoAtividadeEvento.createMany({
          data: atividadeIds.map(atividadeId => ({ tenantId: a.tenantId, eventoId: evento.id, participacaoId: inscricao.id, atividadeId })),
        });
        return e;
      }));
    },
    alterarStatusEtiqueta:(_:unknown,{etiquetaId,status,observacao}:{etiquetaId:string;status:string;observacao?:string},ctx:Contexto)=>{
      const a=equipe(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const e=await tx.etiqueta.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(etiquetaId)}}});
        if(!e) return erro("Etiqueta não encontrada", "NOT_FOUND");
        podeGerirEtiqueta(a,e);
        if (e.tipo==="AGENDAMENTO") await validarAgenda(tx,a.tenantId);
        if (e.tipo==="PARTICIPACAO") await exigirRecurso(a.tenantId,"permiteEventos",tx);
        if (e.tipo==="PARTICIPACAO" && ["PRESENTE","AUSENTE"].includes(status) && a.papel==="ASSESSOR")
          return erro("Registro de presença exige coordenador ou líder", "FORBIDDEN");
        await mudarStatus(tx,e,status,{origem:"EQUIPE",id:a.id},observacao);
        return e;
      }));
    },
    atribuirEtiqueta:(_:unknown,{etiquetaId,responsavelId}:{etiquetaId:string;responsavelId:string},ctx:Contexto)=>{
      const a=equipe(ctx,["LIDER","COORDENADOR"]),rid=id(responsavelId);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const e=await tx.etiqueta.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(etiquetaId)}}});
        if (!e) return erro("Etiqueta não encontrada", "NOT_FOUND");
        const u=await tx.usuarioTenant.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:rid}}});
        if(!u?.ativo) return erro("Responsável não encontrado ou inativo");
        const updated=await tx.etiqueta.update({where:{tenantId_id:{tenantId:a.tenantId,id:e.id}},data:{responsavelId:rid}});
        await tx.historicoEtiqueta.create({data:{tenantId:a.tenantId,etiquetaId:e.id,origem:"EQUIPE",movimentacao:"ATRIBUICAO",usuarioAutorId:a.id,observacao:`Responsável alterado para ${u.nome}`}});
        return updated;
      }));
    },
    definirDataAgendamento: (_:unknown,{etiquetaId,inicioEm,fimEm,local}:{etiquetaId:string;inicioEm:Date;fimEm?:Date|null;local?:string|null},ctx:Contexto)=>{
      const a=equipe(ctx,["LIDER","COORDENADOR"]);
      if(fimEm && fimEm<inicioEm) return erro("Fim anterior ao início");
      return seguro(()=>transacaoSerializavel(async tx=>{
        await validarAgenda(tx,a.tenantId);
        const e=await tx.etiqueta.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(etiquetaId)}}});
        if(!e || e.tipo!=="AGENDAMENTO") return erro("Agendamento não encontrado", "NOT_FOUND");
        const w={tenantId_etiquetaId:{tenantId:a.tenantId,etiquetaId:e.id}};
        const d=await tx.etiquetaAgendamento.findUniqueOrThrow({where:w});
        if(!["SOLICITADO","AGENDADO","CONFIRMADO"].includes(d.status)) return erro("Agendamento encerrado");
        await tx.etiquetaAgendamento.update({where:w,data:{inicioEm,fimEm:fimEm??null,
          ...(local!==undefined?{local}:{}),status:"AGENDADO",confirmadoEm:null}});
        await tx.historicoEtiqueta.create({data:{tenantId:a.tenantId,etiquetaId:e.id,
          origem:"EQUIPE",movimentacao:"REAGENDAMENTO",usuarioAutorId:a.id,
          statusAnterior:d.status,statusNovo:"AGENDADO",observacao:`Data definida: ${inicioEm.toISOString()}`}});
        return e;
      }));
    },
    atualizarDadosSolicitacao: (_:unknown,{etiquetaId,input}:{etiquetaId:string;input:{prazoEm?:Date|null;encaminhamento?:string|null;resposta?:string|null;resultadoFinal?:string|null}},ctx:Contexto)=>{
      const a=equipe(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const e=await tx.etiqueta.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(etiquetaId)}}});
        if(!e || e.tipo!=="SOLICITACAO") return erro("Solicitação não encontrada", "NOT_FOUND");
        podeGerirEtiqueta(a,e);
        const w={tenantId_etiquetaId:{tenantId:a.tenantId,etiquetaId:e.id}};
        const d=await tx.etiquetaSolicitacao.findUniqueOrThrow({where:w});
        if(["CANCELADA","SOLUCIONADA","SEM_SOLUCAO"].includes(d.status)) return erro("Solicitação já encerrada");
        await tx.etiquetaSolicitacao.update({where:w,data:{...input,
          ...(typeof input.resposta==="string"&&input.resposta.trim()?{respondidaEm:new Date()}:{})}});
        await tx.historicoEtiqueta.create({data:{tenantId:a.tenantId,etiquetaId:e.id,
          origem:"EQUIPE",movimentacao:"ALTERACAO_DADOS",usuarioAutorId:a.id,observacao:"Dados da solicitação atualizados"}});
        return e;
      }));
    },
    registrarResultadoAtendimento: (_:unknown,{etiquetaId,resultado}:{etiquetaId:string;resultado:string},ctx:Contexto)=>{
      const a=equipe(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const e=await tx.etiqueta.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(etiquetaId)}}});
        if(!e || e.tipo!=="ATENDIMENTO") return erro("Atendimento não encontrado", "NOT_FOUND");
        podeGerirEtiqueta(a,e);
        const w={tenantId_etiquetaId:{tenantId:a.tenantId,etiquetaId:e.id}};
        const d=await tx.etiquetaAtendimento.findUniqueOrThrow({where:w});
        if(d.status!=="ATENDIDO") return erro("Registre o resultado após atender a Pessoa");
        await tx.etiquetaAtendimento.update({where:w,data:{resultado:texto(resultado,"Resultado",10000)}});
        await tx.historicoEtiqueta.create({data:{tenantId:a.tenantId,etiquetaId:e.id,
          origem:"EQUIPE",movimentacao:"ALTERACAO_DADOS",usuarioAutorId:a.id,observacao:"Resultado registrado"}});
        return e;
      }));
    },
    registrarObservacaoEtiqueta:(_:unknown,{etiquetaId,observacao}:{etiquetaId:string;observacao:string},ctx:Contexto)=>{
      const a=equipe(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const e=await tx.etiqueta.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(etiquetaId)}}});
        if(!e) return erro("Etiqueta não encontrada", "NOT_FOUND");
        return tx.historicoEtiqueta.create({data:{tenantId:a.tenantId,etiquetaId:e.id,
          movimentacao:"OBSERVACAO",origem:"EQUIPE",usuarioAutorId:a.id,observacao:texto(observacao,"Observação",10000)}});
      }));
    },
    salvarMinhaAnotacaoPrivada: (_:unknown, {etiquetaId,texto:conteudo}:{etiquetaId:string;texto:string}, ctx:Contexto) => {
      const {tenantId,id:usuarioAutorId} = equipe(ctx, ["LIDER"]);
      const eid = id(etiquetaId), textoNota = conteudo.trim();
      if (textoNota.length > 2000) return erro("A anotação deve ter até 2000 caracteres");
      const chave = { tenantId, etiquetaId: eid, usuarioAutorId };
      return seguro(() => prisma.$transaction(async tx => {
        await tx.etiqueta.findUniqueOrThrow({ where: { tenantId_id: { tenantId, id: eid } } });
        if (!textoNota) {
          await tx.anotacaoPrivadaEtiqueta.deleteMany({ where: chave });
          return null;
        }
        return tx.anotacaoPrivadaEtiqueta.upsert({
          where: { tenantId_etiquetaId_usuarioAutorId: chave },
          create: { ...chave, texto: textoNota }, update: { texto: textoNota },
        });
      }));
    },

    atualizarAtividadesParticipacao: (
      _: unknown, { etiquetaId, atividadeIds }: { etiquetaId: string; atividadeIds: string[] }, ctx: Contexto,
    ) => {
      const { tenantId, id: usuarioAutorId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
      const eid = id(etiquetaId);
      const selecionadas = idsDeAtividades(atividadeIds);
      return seguro(() => transacaoSerializavel(async tx => {
        await exigirRecurso(tenantId, "permiteEventos", tx);
        const inscricao = await tx.etiquetaParticipacao.findUniqueOrThrow({
          where: { tenantId_etiquetaId: { tenantId, etiquetaId: eid } },
          include: { evento: true, atividades: { select: { atividadeId: true, situacao: true } } },
        });
        if (["CANCELADO", "REALIZADO"].includes(inscricao.evento.status)
          || !["INSCRITO", "CONVIDADO", "CONFIRMADO"].includes(inscricao.status))
          return erro("A edição de atividades está disponível para participações em aberto");
        await validarAtividadesDoEvento(tx, inscricao.evento, selecionadas);
        const anteriores = new Set(inscricao.atividades.map(item => item.atividadeId));
        const removidas = inscricao.atividades.filter(item => !selecionadas.includes(item.atividadeId));
        const adicionadas = selecionadas.filter(atividadeId => !anteriores.has(atividadeId));
        if (removidas.some(item => item.situacao !== null))
          return erro("Mantenha as atividades com resultado registrado");
        if (!removidas.length && !adicionadas.length) return inscricao;
        const vinculo = { tenantId, eventoId: inscricao.eventoId, participacaoId: inscricao.id };
        if (removidas.length) await tx.participacaoAtividadeEvento.deleteMany({
          where: { ...vinculo, atividadeId: { in: removidas.map(item => item.atividadeId) } },
        });
        if (adicionadas.length) await tx.participacaoAtividadeEvento.createMany({
          data: adicionadas.map(atividadeId => ({ ...vinculo, atividadeId })),
        });
        await tx.historicoEtiqueta.create({ data: {
          tenantId, etiquetaId: eid, movimentacao: "ALTERACAO_DADOS", origem: "EQUIPE", usuarioAutorId,
          observacao: "Atividades da participação atualizadas.",
        } });
        return inscricao;
      }));
    },
    registrarSituacaoAtividade: (
      _:unknown, {etiquetaId,atividadeId,situacao}:{etiquetaId:string;atividadeId:string;situacao?:SituacaoAtividadeEvento|null}, ctx:Contexto,
    ) => {
      const {tenantId,id:usuarioAutorId} = equipe(ctx, ["LIDER", "COORDENADOR"]);
      const eid = id(etiquetaId), aid = id(atividadeId);
      return seguro(() => transacaoSerializavel(async tx => {
        await exigirRecurso(tenantId, "permiteEventos", tx);
        const participacao = await tx.etiquetaParticipacao.findUniqueOrThrow({
          where: { tenantId_etiquetaId: { tenantId, etiquetaId: eid } }, include: { evento: true },
        });
        if (participacao.status !== "CONFIRMADO" || participacao.evento.status === "CANCELADO")
          return erro("O registro de atividade exige participação confirmada em um evento disponível");
        const where = { tenantId_eventoId_participacaoId_atividadeId: {
          tenantId, eventoId: participacao.eventoId, participacaoId: participacao.id, atividadeId: aid,
        } };
        const item = await tx.participacaoAtividadeEvento.findUniqueOrThrow({ where, include: { atividade: true } });
        if (item.situacao === (situacao ?? null)) return participacao;
        await tx.participacaoAtividadeEvento.update({ where, data: { situacao: situacao ?? null } });
        const resultado = situacao === "FEITO" ? "Feito" : situacao === "NAO_PARTICIPOU" ? "Não participou" : "Pendente";
        await tx.historicoEtiqueta.create({ data: {
          tenantId, etiquetaId: eid, movimentacao: "ALTERACAO_DADOS", origem: "EQUIPE", usuarioAutorId,
          observacao: `${item.atividade.nome} · ${resultado}`,
        } });
        return participacao;
      }));
    },
    confirmarMinhaParticipacao:(_:unknown,{etiquetaId,confirmar}:{etiquetaId:string;confirmar:boolean},ctx:Contexto)=>{
      const a=pessoaGuard(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        await exigirRecurso(a.tenantId,"permiteEventos",tx);
        const e=await tx.etiqueta.findUnique({where:{tenantId_pessoaId_id:{tenantId:a.tenantId,pessoaId:a.pessoaId,id:id(etiquetaId)}}});
        if (!e || e.tipo!=="PARTICIPACAO") return erro("Participação não encontrada", "NOT_FOUND");
        const p=await tx.etiquetaParticipacao.findUniqueOrThrow({where:{tenantId_pessoaId_etiquetaId:{tenantId:a.tenantId,pessoaId:a.pessoaId,etiquetaId:e.id}}});
        if (p.status!=="INSCRITO" && p.status!=="CONVIDADO" && p.status!=="CONFIRMADO") return erro("Confirmação não permitida neste status");
        const proximo=confirmar?"CONFIRMADO":"RECUSADO";
        if (p.status===proximo) return erro("Participação já está nesse status");
        await mudarStatus(tx,e,proximo,{origem:"PESSOA",id:a.pessoaId});
        return (await doProjecaoTx(tx,a.tenantId,a.pessoaId,e.id));
      }));
    },
    confirmarMeuAgendamento:(_:unknown,{etiquetaId}:{etiquetaId:string},ctx:Contexto)=>{
      const a=pessoaGuard(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        await validarAgenda(tx,a.tenantId);
        const e=await tx.etiqueta.findUnique({where:{tenantId_pessoaId_id:{tenantId:a.tenantId,pessoaId:a.pessoaId,id:id(etiquetaId)}}});
        if(!e||e.tipo!=="AGENDAMENTO") return erro("Agendamento não encontrado", "NOT_FOUND");
        const d=await tx.etiquetaAgendamento.findUniqueOrThrow({where:{tenantId_etiquetaId:{tenantId:a.tenantId,etiquetaId:e.id}}});
        if(d.status!=="AGENDADO") return erro("Agendamento indisponível para confirmação");
        await mudarStatus(tx,e,"CONFIRMADO",{origem:"PESSOA",id:a.pessoaId});
        return doProjecaoTx(tx,a.tenantId,a.pessoaId,e.id);
      }));
    },
    criarMinhaSolicitacao:(_:unknown,{titulo,descricao}:{titulo:string;descricao:string},ctx:Contexto)=>{
      const a=pessoaGuard(ctx);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const dados:Dados={pessoaId:String(a.pessoaId),titulo:texto(titulo,"Título",180),descricao};
        const base=await dadosBase(tx,{tipo:"PESSOA",id:a.id,tenantId:a.tenantId,pessoaId:a.pessoaId},dados,"SOLICITACAO");
        const e=await inserirBase(tx,base,"PESSOA","RECEBIDA",a.pessoaId);
        await tx.etiquetaSolicitacao.create({data:{tenantId:a.tenantId,etiquetaId:e.id}});
        return doProjecaoTx(tx,a.tenantId,a.pessoaId,e.id);
      }));
    },
  },
  Etiqueta:{
    minhaAnotacaoPrivada: (e:{tenantId:number;id:number}, _:unknown, ctx:Contexto) => {
      const {tenantId,id:usuarioAutorId,papel} = equipe(ctx);
      if (tenantId !== e.tenantId) return erro("Acesso negado", "FORBIDDEN");
      if (papel !== "LIDER") return null;
      return prisma.anotacaoPrivadaEtiqueta.findUnique({
        where: { tenantId_etiquetaId_usuarioAutorId: { tenantId, etiquetaId: e.id, usuarioAutorId } },
      });
    },
    pessoa:(e:{tenantId:number;pessoaId:number},_:unknown,ctx:Contexto)=>{
      const a=equipe(ctx);
      if(a.tenantId!==e.tenantId) return erro("Tenant divergente", "FORBIDDEN");
      return prisma.pessoa.findUniqueOrThrow({where:{tenantId_id:{tenantId:e.tenantId,id:e.pessoaId}}});
    },
    atendimento:(e:{tenantId:number;id:number},_:unknown,ctx:Contexto)=>{
      const a=equipe(ctx);if(a.tenantId!==e.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.etiquetaAtendimento.findUnique({where:{tenantId_etiquetaId:{tenantId:e.tenantId,etiquetaId:e.id}}});
    },
    solicitacao:(e:{tenantId:number;id:number},_:unknown,ctx:Contexto)=>{
      const a=equipe(ctx);if(a.tenantId!==e.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.etiquetaSolicitacao.findUnique({where:{tenantId_etiquetaId:{tenantId:e.tenantId,etiquetaId:e.id}}});
    },
    agendamento:(e:{tenantId:number;id:number},_:unknown,ctx:Contexto)=>{
      const a=equipe(ctx);if(a.tenantId!==e.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.etiquetaAgendamento.findUnique({where:{tenantId_etiquetaId:{tenantId:e.tenantId,etiquetaId:e.id}}});
    },
    participacao:(e:{tenantId:number;id:number},_:unknown,ctx:Contexto)=>{
      const a=equipe(ctx);if(a.tenantId!==e.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.etiquetaParticipacao.findFirst({where:{tenantId:e.tenantId,etiquetaId:e.id}});
    },
    responsavel: (e: { tenantId: number; responsavelId: number | null }, _: unknown, ctx: Contexto) => {
      const { tenantId } = equipe(ctx);
      if (tenantId !== e.tenantId) return erro("Acesso negado", "FORBIDDEN");
      if (e.responsavelId === null) return null;
      return prisma.usuarioTenant.findUnique({
        where: { tenantId_id: { tenantId, id: e.responsavelId } }, select: { id: true, nome: true },
      });
    },
    historicos:(e:{tenantId:number;id:number},_:unknown,ctx:Contexto)=>{
      const a=equipe(ctx);if(a.tenantId!==e.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return carregarHistoricos(e.tenantId, e.id);
    }
  },
  EtiquetaAtendimento: {
    validadoPorNome: async (atendimento: { tenantId: number; etiquetaId: number; validadoEm: Date | null }) => {
      if (!atendimento.validadoEm) return null;
      const validacao = await prisma.historicoEtiqueta.findFirst({
        where: {
          tenantId: atendimento.tenantId, etiquetaId: atendimento.etiquetaId,
          origem: "EQUIPE", movimentacao: "ALTERACAO_DADOS", observacao: observacaoValidacaoAtendimento,
        },
        orderBy: { id: "asc" },
        select: { usuarioAutor: { select: { nome: true } } },
      });
      return validacao?.usuarioAutor?.nome ?? null;
    },
    expirado: (d:{entradaEm:Date;status:StatusAtendimento}) =>
      statusAbertosAtendimento.includes(d.status) && d.entradaEm < intervaloDiaGabinete().gte,
  },
  EtiquetaParticipacao:{
    atividades: (p:{tenantId:number;eventoId:number;id:number}, _:unknown, ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      if (tenantId !== p.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.participacaoAtividadeEvento.findMany({
        where: { tenantId, eventoId: p.eventoId, participacaoId: p.id },
        include: { atividade: true }, orderBy: { atividadeId: "asc" },
      });
    },
    evento:(p:{tenantId:number;eventoId:number},_:unknown,ctx:Contexto)=>{
      const a=equipe(ctx);if(a.tenantId!==p.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.evento.findUniqueOrThrow({where:{tenantId_id:{tenantId:p.tenantId,id:p.eventoId}}});
    },
  },
};

async function doProjecaoTx(tx:Transacao,tenantId:number,pessoaId:number,etiquetaId:number) {
  const e=await tx.etiqueta.findUniqueOrThrow({where:{tenantId_pessoaId_id:{tenantId,pessoaId,id:etiquetaId}},
    include:{atendimento:true,solicitacao:true,agendamento:true,participacao:{include:{evento:true}}}});
  return {id:e.id,tipo:e.tipo,titulo:e.titulo,criadoEm:e.criadoEm,
    status:e.atendimento?.status??e.solicitacao?.status??e.agendamento?.status??e.participacao?.status??"INDEFINIDO",
    inicioEm:e.agendamento?.inicioEm??e.participacao?.evento.inicioEm??null,
    eventoTitulo:e.participacao?.evento.titulo??null};
}
