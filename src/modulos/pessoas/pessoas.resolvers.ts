import argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { equipe, pessoa as pessoaGuard } from "../../graphql/guards.js";
import { diaGabinete, exigirRecurso, planoDoGabinete } from "../../graphql/gabinete.js";
import type { Contexto } from "../../graphql/context.js";
import { Prisma, type Pessoa } from "../../generated/prisma/client.js";
import { imagemJpeg, urlImagem } from "../../graphql/imagens.js";
import { erro, id, pagina, seguro, texto, transacaoSerializavel, validarNovaSenha } from "../../graphql/helpers.js";
import {
  cadastroNormalizado, cpfNormalizado, dadosCadastroPessoa, regrasCadastroPessoa, validarCamposPessoa, verificarCpfDisponivel,
  type CampoObrigatorioPessoa, type PessoaInput,
} from "./pessoas.cadastro.js";
import { exportarPessoasCsv, importarPessoasCsv } from "./pessoas.transferencia.js";

type PessoaEdit=Partial<PessoaInput>&{ativo?:boolean};
type LiderancaInput = Pick<PessoaInput, "telefone" | "telefoneSecundario" | "email" | "bairro"> & { nome: string };

function filtroAniversariantesHoje(tenantId: number) {
  const hoje = diaGabinete();
  const mes = Number(hoje.slice(5, 7)), dia = Number(hoje.slice(8));
  return Prisma.sql`WHERE "tenantId" = ${tenantId} AND "ativo"
    AND EXTRACT(MONTH FROM "dataNascimento") = ${mes}
    AND EXTRACT(DAY FROM "dataNascimento") = ${dia}`;
}

async function validarLideranca(
  tx: Prisma.TransactionClient, tenantId: number, valor: string | null | undefined,
  atual: number | null, permiteLiderancas: boolean,
) {
  const liderancaId = valor === undefined ? atual : valor === null ? null : id(valor);
  if (liderancaId !== null && liderancaId !== atual) {
    if (!permiteLiderancas) return erro("Lideranças indisponíveis no plano", "FORBIDDEN");
    if (!await tx.lideranca.findUnique({ where: { tenantId_id: { tenantId, id: liderancaId } } }))
      return erro("Liderança não encontrada", "NOT_FOUND");
  }
  return liderancaId;
}

function corFlag(cor: string) {
  if (!/^#[0-9a-f]{6}$/i.test(cor)) return erro("Informe uma cor hexadecimal no formato #RRGGBB");
  return cor.toLowerCase();
}

async function validarNomeFlag(tx: Prisma.TransactionClient, tenantId: number, nome: string, flagId?: number) {
  const outra = await tx.flagPessoa.findFirst({
    where: { tenantId, nome: { equals: nome, mode: "insensitive" }, ...(flagId !== undefined ? { id: { not: flagId } } : {}) },
  });
  if (outra) return erro("Já existe uma Flag com esse nome", "CONFLICT");
}

export const pessoasResolvers = {
  Query: {
    exportarPessoasCsv,
    distribuicaoPessoas: async (_: unknown, __: unknown, ctx: Contexto) => {
      const { tenantId } = equipe(ctx);
      const grupos = await prisma.pessoa.groupBy({
        by: ["municipio", "bairro"], where: { tenantId, ativo: true }, _count: { _all: true },
      });
      return {
        totalAtivos: grupos.reduce((soma, grupo) => soma + grupo._count._all, 0),
        grupos: grupos.map(({ municipio, bairro, _count }) => ({
          municipio: municipio?.trim() || null, bairro: bairro?.trim() || null, total: _count._all,
        })),
      };
    },
    pessoas: (_: unknown, args: {
      busca?: string; pessoaId?: string; ativo?: boolean; flagId?: string; semFlag?: boolean; limit?: number; offset?: number;
    }, ctx: Contexto) => {
      const a=equipe(ctx);
      const busca=args.busca?.trim();
      const buscaCpf = busca?.replace(/[.\s-]/g, "");
      const contem = { contains: busca ?? "", mode: "insensitive" } as const;
      const { pessoaId, ativo, flagId, semFlag } = args;
      if (flagId != null && semFlag) return erro("Escolha apenas um filtro de Flags");
      return prisma.pessoa.findMany({
        where: {
          tenantId: a.tenantId,
          ...(pessoaId != null ? { id: id(pessoaId) } : {}),
          ...(ativo != null ? { ativo } : {}),
          ...(busca ? { OR: [{ nome: contem }, { bairro: contem }, { telefone: contem }, { telefoneSecundario: contem },
            ...(buscaCpf && /^\d+$/.test(buscaCpf)
              ? [{ cpfNormalizado: { contains: buscaCpf } }, { cpf: { contains: busca } }] : []),
          ] } : {}),
          ...(flagId != null ? { flags: { some: { flagId: id(flagId) } } } : semFlag ? { flags: { none: {} } } : {}),
        },
        ...pagina(args), orderBy: { id: "desc" },
      });
    },
    liderancas: async (_:unknown, args:{busca?:string;limit?:number;offset?:number}, ctx:Contexto) => {
      const {tenantId} = equipe(ctx, ["LIDER", "COORDENADOR"]);
      await exigirRecurso(tenantId, "permiteLiderancas");
      const busca = args.busca?.trim();
      return prisma.lideranca.findMany({
        where: { tenantId, ...(busca ? { nome: { contains: busca, mode: "insensitive" } } : {}) },
        ...pagina(args), orderBy: [{ nome: "asc" }, { id: "asc" }],
      });
    },
    flagsPessoa: (_:unknown, __:unknown, ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      return prisma.flagPessoa.findMany({ where: { tenantId }, orderBy: { nome: "asc" } });
    },
    opcoesLideranca: async (_:unknown, args:{busca?:string;limit?:number;offset?:number}, ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      await exigirRecurso(tenantId, "permiteLiderancas");
      const busca = args.busca?.trim();
      return prisma.lideranca.findMany({
        select: { id: true, nome: true },
        where: { tenantId, ...(busca ? { nome: { contains: busca, mode: "insensitive" } } : {}) },
        ...pagina(args), orderBy: [{ nome: "asc" }, { id: "asc" }],
      });
    },
    aniversariantesHoje: (_:unknown, args:{limit?:number;offset?:number}, ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      const {take, skip} = pagina(args);
      return prisma.$queryRaw<Pessoa[]>`
        SELECT * FROM "Pessoa"
        ${filtroAniversariantesHoje(tenantId)}
        ORDER BY "nome", "id" LIMIT ${take} OFFSET ${skip}
      `;
    },
    totalAniversariantesHoje: async (_: unknown, __: unknown, ctx: Contexto) => {
      const { tenantId } = equipe(ctx);
      const [resultado] = await prisma.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*)::integer AS total FROM "Pessoa" ${filtroAniversariantesHoje(tenantId)}
      `;
      return resultado?.total ?? 0;
    },
    pessoa: (_:unknown,{id:pessoaId}:{id:string},ctx:Contexto) => {
      const a=equipe(ctx);
      return prisma.pessoa.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:id(pessoaId)}}});
    },
    minhaPessoa: (_:unknown,__:unknown,ctx:Contexto) => {
      const a=pessoaGuard(ctx);
      return prisma.pessoa.findUniqueOrThrow({where:{tenantId_id:{tenantId:a.tenantId,id:a.pessoaId}}});
    },
    acessoPessoa: (_:unknown,{pessoaId}:{pessoaId:string},ctx:Contexto) => {
      const a=equipe(ctx,["LIDER","COORDENADOR"]);
      return prisma.acessoPessoa.findUnique({where:{tenantId_pessoaId:{tenantId:a.tenantId,pessoaId:id(pessoaId)}}});
    },
  },
  Mutation: {
    importarPessoasCsv,
    definirCamposObrigatoriosPessoa: (_: unknown, { campos }: { campos: CampoObrigatorioPessoa[] }, ctx: Contexto) => {
      const { tenantId } = equipe(ctx, ["LIDER"]);
      return seguro(() => transacaoSerializavel(async tx => {
        const { plano } = await regrasCadastroPessoa(tenantId, tx);
        if (!plano.permiteLiderancas && campos.includes("liderancaId"))
          return erro("Lideranças indisponíveis no plano", "FORBIDDEN");
        const selecionados = [...new Set(campos)];
        await tx.tenant.update({ where: { id: tenantId }, data: { camposObrigatoriosPessoa: selecionados } });
        return selecionados;
      }));
    },
    criarPessoa: (_:unknown,{input}:{input:PessoaInput},ctx:Contexto) => {
      const a=equipe(ctx);
      const foto = input.fotoBase64 == null ? undefined : imagemJpeg(input.fotoBase64);
      const cpf = cpfNormalizado(input.cpf);
      return seguro(()=>transacaoSerializavel(async tx=>{
        const { plano, obrigatorios } = await regrasCadastroPessoa(a.tenantId, tx);
        if (plano.limitePessoas !== null && await tx.pessoa.count({where:{tenantId:a.tenantId,ativo:true}})>=plano.limitePessoas)
          return erro("Limite de pessoas do plano atingido", "FORBIDDEN");
        const liderancaId = await validarLideranca(tx, a.tenantId, input.liderancaId, null, plano.permiteLiderancas);
        const dados = { ...dadosCadastroPessoa(input), cpf, tenantId: a.tenantId, liderancaId };
        validarCamposPessoa(dados, obrigatorios);
        await verificarCpfDisponivel(tx, a.tenantId, cpf);
        return tx.pessoa.create({ data: { ...dados, ...(foto ? { foto: { create: { dados: foto } } } : {}) } });
      }));
    },
    editarPessoa: (_:unknown,{id:pessoaId,input}:{id:string;input:PessoaEdit},ctx:Contexto) => {
      const a=equipe(ctx);
      const foto = input.fotoBase64 == null ? input.fotoBase64 : imagemJpeg(input.fotoBase64);
      if (input.ativo === null) return erro("A situação do cadastro não pode ser nula");
      const novoCpf = input.cpf !== undefined ? cpfNormalizado(input.cpf) : undefined;
      // Reativar uma pessoa também consome uma vaga do plano.
      return seguro(()=>transacaoSerializavel(async tx=>{
        const pid=id(pessoaId),atual=await tx.pessoa.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:pid}}});
        if (!atual) return erro("Pessoa não encontrada", "NOT_FOUND");
        const { plano, obrigatorios } = await regrasCadastroPessoa(a.tenantId, tx);
        if (!atual.ativo && input.ativo === true) {
          if (plano.limitePessoas!==null && await tx.pessoa.count({where:{tenantId:a.tenantId,ativo:true}})>=plano.limitePessoas)
            return erro("Limite de pessoas do plano atingido");
        }
        const liderancaId = await validarLideranca(tx, a.tenantId, input.liderancaId, atual.liderancaId, plano.permiteLiderancas);
        const dados = { ...dadosCadastroPessoa(input), liderancaId,
          ...(novoCpf !== undefined ? { cpf: novoCpf } : {}),
          ...(input.ativo !== undefined ? { ativo: input.ativo } : {}) };
        validarCamposPessoa({ ...atual, ...dados }, obrigatorios);
        if (novoCpf !== undefined && novoCpf !== atual.cpfNormalizado)
          await verificarCpfDisponivel(tx, a.tenantId, novoCpf, atual.id);
        const pessoa = await tx.pessoa.update({ where: { tenantId_id: { tenantId: a.tenantId, id: pid } }, data: dados });
        if (foto === null) await tx.fotoPessoa.deleteMany({ where: { pessoaId: pid } });
        else if (foto) await tx.fotoPessoa.upsert({
          where: { pessoaId: pid }, create: { pessoaId: pid, dados: foto }, update: { dados: foto },
        });
        return pessoa;
      }));
    },
    criarLideranca: (_:unknown, {input}:{input:LiderancaInput}, ctx:Contexto) => {
      const {tenantId} = equipe(ctx, ["LIDER", "COORDENADOR"]);
      return seguro(() => transacaoSerializavel(async tx => {
        await exigirRecurso(tenantId, "permiteLiderancas", tx);
        return tx.lideranca.create({ data: { ...cadastroNormalizado(input), tenantId, nome: texto(input.nome, "Nome", 150) } });
      }));
    },
    editarLideranca: (_:unknown, {id:liderancaId,input}:{id:string;input:Partial<LiderancaInput>}, ctx:Contexto) => {
      const {tenantId} = equipe(ctx, ["LIDER", "COORDENADOR"]);
      return seguro(() => transacaoSerializavel(async tx => {
        await exigirRecurso(tenantId, "permiteLiderancas", tx);
        return tx.lideranca.update({
          where: { tenantId_id: { tenantId, id: id(liderancaId) } }, data: cadastroNormalizado(input),
        });
      }));
    },
    criarFlagPessoa: (_:unknown, {nome,cor}:{nome:string;cor:string}, ctx:Contexto) => {
      const {tenantId} = equipe(ctx, ["LIDER"]);
      const nomeFlag = texto(nome, "Nome da Flag", 100), corNormalizada = corFlag(cor);
      return seguro(() => transacaoSerializavel(async tx => {
        await validarNomeFlag(tx, tenantId, nomeFlag);
        return tx.flagPessoa.create({ data: { tenantId, nome: nomeFlag, cor: corNormalizada } });
      }));
    },
    editarFlagPessoa: (_:unknown, {id:flagId,nome,cor}:{id:string;nome:string;cor:string}, ctx:Contexto) => {
      const {tenantId} = equipe(ctx, ["LIDER"]);
      const fid = id(flagId), nomeFlag = texto(nome, "Nome da Flag", 100), corNormalizada = corFlag(cor);
      return seguro(() => transacaoSerializavel(async tx => {
        await validarNomeFlag(tx, tenantId, nomeFlag, fid);
        return tx.flagPessoa.update({
          where: { tenantId_id: { tenantId, id: fid } }, data: { nome: nomeFlag, cor: corNormalizada },
        });
      }));
    },
    definirFlagsPessoa: (_:unknown, {pessoaId,flagIds}:{pessoaId:string;flagIds:string[]}, ctx:Contexto) => {
      const {tenantId} = equipe(ctx, ["LIDER", "COORDENADOR"]);
      const pid = id(pessoaId), ids = [...new Set(flagIds.map(id))];
      return seguro(() => transacaoSerializavel(async tx => {
        const pessoa = await tx.pessoa.findUniqueOrThrow({ where: { tenantId_id: { tenantId, id: pid } } });
        if (await tx.flagPessoa.count({ where: { tenantId, id: { in: ids } } }) !== ids.length)
          return erro("Flag não encontrada", "NOT_FOUND");
        await tx.vinculoFlagPessoa.deleteMany({ where: { tenantId, pessoaId: pid, flagId: { notIn: ids } } });
        if (ids.length) await tx.vinculoFlagPessoa.createMany({
          data: ids.map(flagId => ({ tenantId, pessoaId: pid, flagId })), skipDuplicates: true,
        });
        return pessoa;
      }));
    },
    configurarAcessoPessoa: async (_:unknown,{pessoaId,login,senha}:{pessoaId:string;login:string;senha:string},ctx:Contexto) => {
      const a=equipe(ctx,["LIDER","COORDENADOR"]),pid=id(pessoaId);
      validarNovaSenha(senha);
      const senhaHash=await argon2.hash(senha);
      return seguro(()=>prisma.$transaction(async tx=>{
        const p=await tx.pessoa.findUnique({where:{tenantId_id:{tenantId:a.tenantId,id:pid}}});
        if (!p?.ativo) return erro("Pessoa inexistente ou inativa");
        const normalizado=texto(login,"Login",255).toLowerCase();
        // Conta inicia inativa e deve passar por verificação/provisionamento controlado.
        return tx.acessoPessoa.upsert({where:{tenantId_pessoaId:{tenantId:a.tenantId,pessoaId:pid}},
          create:{tenantId:a.tenantId,pessoaId:pid,login:normalizado,senhaHash,ativo:false},
          update:{login:normalizado,senhaHash,ativo:false,verificadoEm:null},
        });
      }));
    },
    definirAtivoAcessoPessoa: (_:unknown,{pessoaId,ativo}:{pessoaId:string;ativo:boolean},ctx:Contexto) => {
      const a=equipe(ctx,["LIDER","COORDENADOR"]);
      // Um fluxo de verificação de identidade é requisito antes de habilitar contas reais.
      return seguro(()=>prisma.acessoPessoa.update({where:{tenantId_pessoaId:{tenantId:a.tenantId,pessoaId:id(pessoaId)}},data:{ativo,verificadoEm:ativo?new Date():null}}));
    },
  },
  Pessoa: {
    fotoUrl: async (p: Pessoa, _: unknown, ctx: Contexto) => {
      const { tenantId } = equipe(ctx);
      if (tenantId !== p.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return urlImagem(await prisma.fotoPessoa.findUnique({ where: { pessoaId: p.id } }));
    },
    nome: (p: Pessoa) => p.nome || "Pessoa sem nome",
    nomeCadastro: (p: Pessoa) => p.nome,
    cpf: (p: Pessoa) => p.cpfNormalizado ?? p.cpf,
    cpfPendente: (p: Pessoa) => p.cpfNormalizado === null,
    totalEtiquetas: (p:Pessoa, _:unknown, ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      if (tenantId !== p.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.etiqueta.count({ where: { tenantId, pessoaId: p.id } });
    },
    lideranca: async (p:Pessoa, _:unknown, ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      if (tenantId !== p.tenantId) return erro("Acesso negado", "FORBIDDEN");
      if (p.liderancaId === null || !(await planoDoGabinete(tenantId)).permiteLiderancas) return null;
      return prisma.lideranca.findUnique({ where: { tenantId_id: { tenantId, id: p.liderancaId } } });
    },
    flags: async (p:Pessoa, _:unknown, ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      if (tenantId !== p.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.flagPessoa.findMany({ where: { tenantId, pessoas: { some: { pessoaId: p.id } } }, orderBy: { nome: "asc" } });
    },
  },
  Lideranca: {
    totalPessoas: (l:{tenantId:number;id:number}, _:unknown, ctx:Contexto) => {
      const {tenantId} = equipe(ctx);
      if (tenantId !== l.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return prisma.pessoa.count({ where: { tenantId, liderancaId: l.id, ativo: true } });
    },
  },
};

