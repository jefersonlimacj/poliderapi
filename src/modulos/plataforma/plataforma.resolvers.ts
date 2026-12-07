import argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { equipe, plataforma } from "../../graphql/guards.js";
import type { Contexto } from "../../graphql/context.js";
import type { LicencaTenant, Plano, Tenant } from "../../generated/prisma/client.js";
import { emailNormalizado, erro, id, intervaloMensalUtc, pagina, seguro, texto, transacaoSerializavel, validarNovaSenha, verificarDataFutura } from "../../graphql/helpers.js";
import { camposObrigatoriosPessoa } from "../pessoas/pessoas.cadastro.js";
import { executarAcaoGabinete } from "./gabinetes.exclusao.js";
import { listarGabinetesComUso } from "./gabinetes.uso.js";

type AcaoGabineteArgs = { input: Parameters<typeof executarAcaoGabinete>[1] };

type PlanoInput = {
  nome:string;codigo:string;descricao?:string|null;limiteUsuarios:number;limitePessoas?:number|null;
  limiteAtendimentosMensais?:number|null;limiteArmazenamentoMB:number;
  permiteUploads?:boolean|null;permiteRelatorios?:boolean|null;permiteAgenda?:boolean|null;permiteMarcacoes?:boolean|null;
  permiteLiderancas?:boolean|null;exigeLideranca?:boolean|null;permiteEventos?:boolean|null;
};
function validarLiderancas(permite: boolean, exige: boolean) {
  if (exige && !permite) return erro("Habilite lideranças antes de exigir o vínculo");
}
function validarLimites(i: Partial<PlanoInput>) {
  for (const chave of ["limiteUsuarios", "limitePessoas", "limiteAtendimentosMensais", "limiteArmazenamentoMB"] as const) {
    const v=i[chave];
    if (v !== null && v !== undefined && (!Number.isSafeInteger(v) || v < 0 || (chave === "limiteUsuarios" && v < 1)))
      return erro(`Limite inválido: ${chave}`);
  }
}
function filtroGabinetesPlataforma(ctx: Contexto) {
  const ator = plataforma(ctx);
  return ator.papel === "SELLER" ? { criadoPorId: ator.id } : {};
}
function vendedorPodeVer(ctx:Contexto, criadoPorId:number|null) {
  const ator = plataforma(ctx);
  if (ator.papel === "SELLER" && criadoPorId !== ator.id) return erro("Tenant não encontrado", "NOT_FOUND");
}
type VendedorInput = { nome: string; email: string; senha: string };
async function criarContaVendedor(ctx: Contexto, input: VendedorInput) {
  const {id:criadoPorId} = plataforma(ctx, true);
  validarNovaSenha(input.senha);
  const nome = texto(input.nome, "Nome", 150), email = emailNormalizado(input.email);
  const senhaHash = await argon2.hash(input.senha);
  return seguro(() => prisma.usuarioPlataforma.create({ data: { nome, email, senhaHash, papel: "SELLER", criadoPorId } }));
}
export const plataformaResolvers = {
  Query: {
    meuUsuarioPlataforma: (_:unknown, __:unknown, ctx:Contexto) => {
      const ator = plataforma(ctx);
      return seguro(() => prisma.usuarioPlataforma.findUniqueOrThrow({ where: { id: ator.id, ativo: true } }));
    },
    listarSellers: (_:unknown, args:{limit?:number;offset?:number}, ctx:Contexto) => {
      plataforma(ctx, true);
      return prisma.usuarioPlataforma.findMany({ where: { papel: "SELLER" }, ...pagina(args), orderBy: { id: "desc" } });
    },
    buscarSeller: (_:unknown, {id:sellerId}:{id:string}, ctx:Contexto) => {
      plataforma(ctx, true);
      return prisma.usuarioPlataforma.findFirst({ where: { id: id(sellerId), papel: "SELLER" } });
    },
    meuGabinete: (_:unknown,__:unknown,ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      return prisma.tenant.findUniqueOrThrow({where:{id:tenantId},include:{plano:true}});
    },
    planos: (_:unknown,args:{ativos?:boolean|null;limit?:number;offset?:number},ctx:Contexto) => {
      const ator=plataforma(ctx);
      const ativo = ator.papel === "SELLER" ? true : args.ativos;
      return prisma.plano.findMany({where: ativo == null ? {} : {ativo},...pagina(args),orderBy:{id:"desc"}});
    },
    plano: async (_:unknown,{id:planoId}:{id:string},ctx:Contexto) => {
      const ator = plataforma(ctx);
      return prisma.plano.findFirst({where:{id:id(planoId),...(ator.papel === "SELLER" ? {ativo:true}:{})}});
    },
    tenants: (_:unknown,args:{limit?:number;offset?:number},ctx:Contexto) =>
      prisma.tenant.findMany({where:filtroGabinetesPlataforma(ctx),...pagina(args),orderBy:{id:"desc"}}),
    gabinetesComUso: (_:unknown, args:{limit?:number;offset?:number}, ctx:Contexto) =>
      listarGabinetesComUso(filtroGabinetesPlataforma(ctx), pagina(args)),
    tenant: async (_:unknown,{id:tenantId}:{id:string},ctx:Contexto) => {
      const t=await prisma.tenant.findUnique({where:{id:id(tenantId)}});
      if (t) vendedorPodeVer(ctx,t.criadoPorId); else plataforma(ctx);
      return t;
    },
    usuariosPlataforma: (_:unknown,args:{limit?:number;offset?:number},ctx:Contexto) => {
      plataforma(ctx,true);
      return prisma.usuarioPlataforma.findMany({...pagina(args),orderBy:{id:"desc"}});
    }
  },
  Mutation: {
    limparDadosGabinete: (_:unknown, { input }: AcaoGabineteArgs, ctx: Contexto) =>
      executarAcaoGabinete(ctx, input, "limpar"),
    excluirGabinete: (_:unknown, { input }: AcaoGabineteArgs, ctx: Contexto) =>
      executarAcaoGabinete(ctx, input, "excluir"),
    criarPlano: (_:unknown,{input}:{input:PlanoInput},ctx:Contexto) => {
      plataforma(ctx,true); validarLimites(input);
      validarLiderancas(input.permiteLiderancas ?? false, input.exigeLideranca ?? false);
      return seguro(()=>prisma.plano.create({data:{
        nome:texto(input.nome,"Nome",100),codigo:texto(input.codigo,"Código",50).toUpperCase(),
        descricao:input.descricao??null,limiteUsuarios:input.limiteUsuarios,
        limitePessoas:input.limitePessoas??null,limiteAtendimentosMensais:input.limiteAtendimentosMensais??null,
        limiteArmazenamentoMB:input.limiteArmazenamentoMB,permiteUploads:input.permiteUploads??false,
        permiteRelatorios:input.permiteRelatorios??false,permiteAgenda:input.permiteAgenda??false,
        permiteMarcacoes:input.permiteMarcacoes??false,
        permiteLiderancas:input.permiteLiderancas??false,exigeLideranca:input.exigeLideranca??false,
        permiteEventos:input.permiteEventos??input.permiteAgenda??false,
      }}));
    },
    editarPlano: async (_:unknown,{id:planoId,input}:{id:string;input:Partial<Omit<PlanoInput,"codigo"|"permiteUploads"|"permiteRelatorios"|"permiteAgenda"|"permiteLiderancas"|"exigeLideranca"|"permiteEventos"|"permiteMarcacoes">>&{
      ativo?:boolean;permiteUploads?:boolean;permiteRelatorios?:boolean;permiteAgenda?:boolean;permiteMarcacoes?:boolean;
      permiteLiderancas?:boolean;exigeLideranca?:boolean;permiteEventos?:boolean;
    }},ctx:Contexto) => {
      plataforma(ctx,true); validarLimites(input);
      const identificador=id(planoId);
      const {ativo,...rest}=input;
      const obrigatorios = [rest.nome, rest.limiteUsuarios, rest.limiteArmazenamentoMB,
        rest.permiteUploads, rest.permiteRelatorios, rest.permiteAgenda, rest.permiteLiderancas,
        rest.exigeLideranca, rest.permiteEventos, rest.permiteMarcacoes, ativo];
      if (obrigatorios.some(valor => valor === null)) return erro("Campos obrigatórios não podem ser nulos");
      return seguro(() => transacaoSerializavel(async tx => {
        const plano = await tx.plano.findUniqueOrThrow({ where: { id: identificador } });
        if (Object.keys(rest).some(chave => chave !== "permiteMarcacoes")) {
          const vinculados = await tx.tenant.count({ where: { planoId: identificador } });
          if (vinculados > 0) return erro("Plano em uso: crie outro plano e migre os tenants");
        }
        validarLiderancas(rest.permiteLiderancas ?? plano.permiteLiderancas, rest.exigeLideranca ?? plano.exigeLideranca);
        return tx.plano.update({ where: { id: identificador }, data: {
          ...rest, ...(ativo == null ? {} : {ativo}), ...(rest.nome !== undefined ? {nome:texto(rest.nome,"Nome",100)}:{}),
        } });
      }));
    },
    criarTenant: async (_:unknown,{input}:{input:{nome:string;slug:string;emailContato?:string|null;telefoneContato?:string|null;planoId?:string|null}},ctx:Contexto) => {
      const a=plataforma(ctx);
      const codigo=process.env.PLANO_PADRAO_CODIGO;
      const slug=texto(input.slug,"Slug",100).toLowerCase();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return erro("Slug inválido");
      const planoId = input.planoId == null ? null : id(input.planoId);
      if (planoId === null && !codigo) return erro("PLANO_PADRAO_CODIGO não configurado", "INTERNAL_SERVER_ERROR");
      return seguro(() => transacaoSerializavel(async tx => {
        const plano = await tx.plano.findUniqueOrThrow({ where: planoId === null ? { codigo: codigo! } : { id: planoId } });
        if (!plano.ativo) return erro("Plano indisponível");
        return tx.tenant.create({ data: {
          nome:texto(input.nome,"Nome",150),slug,emailContato:input.emailContato?.trim()||null,
          telefoneContato:input.telefoneContato?.trim()||null,
          plano:{connect:{id:plano.id}},criadoPor:{connect:{id:a.id}},
          licenca:{create:{status:"PENDENTE"}},
        } });
      }));
    },
    editarTenant: async (_:unknown,{id:tenantId,input}:{id:string;input:{nome?:string;emailContato?:string|null;telefoneContato?:string|null}},ctx:Contexto) => {
      plataforma(ctx,true);
      return seguro(()=>prisma.tenant.update({where:{id:id(tenantId)},data:{
        ...input,...(input.nome!==undefined?{nome:texto(input.nome,"Nome",150)}:{})
      }}));
    },
    alterarPlanoTenant: async (_:unknown,{tenantId,planoId}:{tenantId:string;planoId:string},ctx:Contexto) => {
      plataforma(ctx,true);
      const tid=id(tenantId),pid=id(planoId);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const p=await tx.plano.findUnique({where:{id:pid}});
        if (!p?.ativo) return erro("Plano não disponível");
        const [usuarios,pessoas,atendimentos]=await Promise.all([
          tx.usuarioTenant.count({where:{tenantId:tid,ativo:true}}),
          tx.pessoa.count({where:{tenantId:tid,ativo:true}}),
          tx.etiquetaAtendimento.count({where:{tenantId:tid,entradaEm:intervaloMensalUtc()}}),
        ]);
        if (usuarios>p.limiteUsuarios || (p.limitePessoas!==null && pessoas>p.limitePessoas) ||
            (p.limiteAtendimentosMensais!==null && atendimentos>p.limiteAtendimentosMensais))
          return erro("Uso atual excede os limites do novo plano");
        // OBS.: limiteArmazenamentoMB depende de futura tabela de arquivos; ver README.
        return tx.tenant.update({where:{id:tid},data:{planoId:pid}});
      }));
    },
    ativarLicenca: async (_:unknown,{tenantId,expiraEm,emTeste=false}:{tenantId:string;expiraEm?:Date|null;emTeste?:boolean},ctx:Contexto) => {
      plataforma(ctx,true);verificarDataFutura(expiraEm);
      if (emTeste && !expiraEm) return erro("Licença de teste precisa de expiração");
      const tid=id(tenantId);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const t=await tx.tenant.findUnique({where:{id:tid},include:{licenca:true}});
        if (!t || !t.licenca || t.status==="ENCERRADO") return erro("Tenant ou licença indisponível");
        await tx.tenant.update({where:{id:tid},data:{status:"ATIVO"}});
        return tx.licencaTenant.update({where:{tenantId:tid},data:{
          status:emTeste?"EM_TESTE":"ATIVA",inicioEm:new Date(),expiraEm:expiraEm??null,
          bloqueadaEm:null,motivoBloqueio:null,
        }});
      }));
    },
    bloquearLicenca: async (_:unknown,{tenantId,motivo}:{tenantId:string;motivo:string},ctx:Contexto) => {
      plataforma(ctx,true);
      return seguro(()=>prisma.licencaTenant.update({where:{tenantId:id(tenantId)},data:{status:"BLOQUEADA",bloqueadaEm:new Date(),motivoBloqueio:texto(motivo,"Motivo",255)}}));
    },
    criarVendedor: (_:unknown,{input}:{input:VendedorInput},ctx:Contexto) => criarContaVendedor(ctx, input),
    criarSeller: (_:unknown,{input}:{input:VendedorInput},ctx:Contexto) => criarContaVendedor(ctx, input),
    atualizarSeller: (_:unknown, {id:sellerId,input}:{id:string;input:{nome?:string|null;email?:string|null}}, ctx:Contexto) => {
      plataforma(ctx, true);
      if (input.nome === null || input.email === null) return erro("Nome e e-mail não aceitam null");
      const data = {
        ...(input.nome !== undefined ? { nome: texto(input.nome, "Nome", 150) } : {}),
        ...(input.email !== undefined ? { email: emailNormalizado(input.email) } : {}),
      };
      if (!Object.keys(data).length) return erro("Informe ao menos um campo");
      return seguro(() => prisma.usuarioPlataforma.update({ where: { id: id(sellerId), papel: "SELLER" }, data }));
    },
    alterarStatusSeller: (_:unknown, {id:sellerId,ativo}:{id:string;ativo:boolean}, ctx:Contexto) => {
      plataforma(ctx, true);
      return seguro(() => prisma.usuarioPlataforma.update({ where: { id: id(sellerId), papel: "SELLER" }, data: { ativo } }));
    },
    alterarAtivoUsuarioPlataforma: (_:unknown,{id:uid,ativo}:{id:string;ativo:boolean},ctx:Contexto) => {
      const a=plataforma(ctx,true);
      if (a.id===id(uid) && !ativo) return erro("Não é permitido desativar a própria conta");
      return seguro(()=>prisma.usuarioPlataforma.update({where:{id:id(uid)},data:{ativo}}));
    },
    criarLiderInicial: async (_:unknown,{input}:{input:{tenantId:string;nome:string;email:string;senha:string;telefone?:string}},ctx:Contexto) => {
      plataforma(ctx,true);
      validarNovaSenha(input.senha);
      const tid=id(input.tenantId),senhaHash=await argon2.hash(input.senha);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const t=await tx.tenant.findUnique({where:{id:tid},include:{plano:true}});
        if (!t || t.status==="ENCERRADO") return erro("Tenant inválido");
        const total=await tx.usuarioTenant.count({where:{tenantId:tid,ativo:true}});
        if (total>=t.plano.limiteUsuarios) return erro("Limite de usuários atingido");
        // Apenas o primeiro líder pode ser provisionado pela plataforma.
        if (await tx.usuarioTenant.count({where:{tenantId:tid,papel:"LIDER"}})) return erro("Líder inicial já provisionado");
        return tx.usuarioTenant.create({data:{tenantId:tid,nome:texto(input.nome,"Nome",150),email:emailNormalizado(input.email),telefone:input.telefone == null ? null : texto(input.telefone,"Contato 1",30),senhaHash,papel:"LIDER"}});
      }));
    },
  },
  Tenant: {
    plano: (t: Tenant & { plano?: Plano }) => t.plano ?? prisma.plano.findUniqueOrThrow({ where: { id: t.planoId } }),
    camposObrigatoriosPessoa: async (t: Tenant & { plano?: Plano }) =>
      camposObrigatoriosPessoa(t.camposObrigatoriosPessoa, t.plano ?? await prisma.plano.findUniqueOrThrow({ where: { id: t.planoId } })),
    licenca: (t: { id: number; licenca?: LicencaTenant | null }) =>
      t.licenca === undefined ? prisma.licencaTenant.findUnique({ where: { tenantId: t.id } }) : t.licenca,
  },
  UsuarioPlataforma: {
    criadoEm: (u:{criadoEm:Date}) => u.criadoEm.toISOString(),
    atualizadoEm: (u:{atualizadoEm:Date}) => u.atualizadoEm.toISOString(),
    ultimoLoginEm: (u:{ultimoLoginEm:Date|null}) => u.ultimoLoginEm?.toISOString() ?? null,
  },
};


