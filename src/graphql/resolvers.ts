import { authResolvers as authLegado } from "./models/auth/auth.resolvers.js";
import { DateTime } from "./scalars.js";
import { authResolvers } from "../modulos/auth/auth.resolvers.js";
import { plataformaResolvers } from "../modulos/plataforma/plataforma.resolvers.js";
import { equipeResolvers } from "../modulos/equipe/equipe.resolvers.js";
import { pessoasResolvers } from "../modulos/pessoas/pessoas.resolvers.js";
import { eventosResolvers } from "../modulos/eventos/eventos.resolvers.js";
import { etiquetasResolvers } from "../modulos/etiquetas/etiquetas.resolvers.js";
import { marcacoesResolvers } from "../modulos/marcacoes/marcacoes.resolvers.js";
import { imagemJpeg, urlImagem } from "./imagens.js";
import { equipe } from "./guards.js";
import { erro, texto } from "./helpers.js";
import type { Contexto } from "./context.js";
import { prisma } from "../lib/prisma.js";

export const resolvers = {
  DateTime,
  Query: {
    _health:()=>true,
    totalEtiquetasEmitidas: (_: unknown, __: unknown, ctx: Contexto) => {
      const { tenantId } = equipe(ctx);
      return prisma.etiqueta.count({ where: { tenantId } });
    },
    ...plataformaResolvers.Query,
    ...equipeResolvers.Query,
    ...pessoasResolvers.Query,
    ...eventosResolvers.Query,
    ...etiquetasResolvers.Query,
    ...marcacoesResolvers.Query,
  },
  Mutation: {
    _noop:()=>true,
    definirPainelFila: (_: unknown, args: {
      bipFila: boolean; vozFila: boolean; fraseFila?: string | null;
      videoFilaAtivo: boolean; videoFilaId?: string | null;
    }, ctx: Contexto) => {
      const { tenantId } = equipe(ctx, ["LIDER"]);
      const { bipFila, vozFila, fraseFila, videoFilaAtivo, videoFilaId } = args;
      if (videoFilaId && !/^[a-zA-Z0-9_-]{11}$/.test(videoFilaId))
        return erro("Vídeo do YouTube inválido", "BAD_USER_INPUT");
      if (videoFilaAtivo && !videoFilaId) return erro("Informe o vídeo do YouTube", "BAD_USER_INPUT");
      return prisma.tenant.update({
        where: { id: tenantId },
        data: {
          bipFila, vozFila, videoFilaAtivo, videoFilaId: videoFilaId || null,
          fraseFila: fraseFila?.trim() ? texto(fraseFila, "Frase da chamada", 500) : null,
        },
      });
    },
    definirMensagemAniversario: (_: unknown, { mensagem }: { mensagem: string }, ctx: Contexto) => {
      const { tenantId } = equipe(ctx, ["LIDER"]);
      return prisma.tenant.update({
        where: { id: tenantId },
        data: { mensagemAniversario: mensagem.trim() ? texto(mensagem, "Mensagem de aniversário", 500) : null },
      });
    },
    ...authResolvers.Mutation, ...authLegado.Mutation,
    ...plataformaResolvers.Mutation,
    ...equipeResolvers.Mutation,
    ...pessoasResolvers.Mutation,
    ...eventosResolvers.Mutation,
    ...etiquetasResolvers.Mutation,
    ...marcacoesResolvers.Mutation,
    alterarMinhaFoto: async (_: unknown, { fotoBase64 }: { fotoBase64: string | null }, ctx: Contexto) => {
      const { id: usuarioId } = equipe(ctx);
      if (fotoBase64 == null) await prisma.fotoUsuarioTenant.deleteMany({ where: { usuarioId } });
      else {
        const dados = imagemJpeg(fotoBase64);
        await prisma.fotoUsuarioTenant.upsert({ where: { usuarioId }, create: { usuarioId, dados }, update: { dados } });
      }
      return prisma.usuarioTenant.findUniqueOrThrow({ where: { id: usuarioId } });
    },
    alterarLogoGabinete: async (_: unknown, { logoBase64 }: { logoBase64: string | null }, ctx: Contexto) => {
      const { tenantId } = equipe(ctx, ["LIDER"]);
      if (logoBase64 == null) await prisma.logoGabinete.deleteMany({ where: { tenantId } });
      else {
        const dados = imagemJpeg(logoBase64);
        await prisma.logoGabinete.upsert({ where: { tenantId }, create: { tenantId, dados }, update: { dados } });
      }
      return prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    },
  },
  Tenant: {
    ...plataformaResolvers.Tenant,
    logoUrl: async (gabinete: { id: number }, _: unknown, ctx: Contexto) => {
      if (equipe(ctx).tenantId !== gabinete.id) return erro("Acesso negado", "FORBIDDEN");
      return urlImagem(await prisma.logoGabinete.findUnique({ where: { tenantId: gabinete.id } }));
    },
  },
  UsuarioTenant: {
    fotoUrl: async (usuario: { id: number; tenantId: number }, _: unknown, ctx: Contexto) => {
      if (equipe(ctx).tenantId !== usuario.tenantId) return erro("Acesso negado", "FORBIDDEN");
      return urlImagem(await prisma.fotoUsuarioTenant.findUnique({ where: { usuarioId: usuario.id } }));
    },
  },
  UsuarioPlataforma:plataformaResolvers.UsuarioPlataforma,
  Pessoa:pessoasResolvers.Pessoa,
  Lideranca:pessoasResolvers.Lideranca,
  Evento:eventosResolvers.Evento,
  Etiqueta:etiquetasResolvers.Etiqueta,
  EtiquetaAtendimento:etiquetasResolvers.EtiquetaAtendimento,
  EtiquetaParticipacao:etiquetasResolvers.EtiquetaParticipacao,
};


