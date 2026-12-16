import { authTypeDefs as authLegadoTypes } from "./models/auth/auth.typeDefs.js";
import { authTypeDefs } from "../modulos/auth/auth.types.js";
import { plataformaTypeDefs } from "../modulos/plataforma/plataforma.types.js";
import { equipeTypeDefs } from "../modulos/equipe/equipe.types.js";
import { pessoasTypeDefs } from "../modulos/pessoas/pessoas.types.js";
import { eventosTypeDefs } from "../modulos/eventos/eventos.types.js";
import { etiquetasTypeDefs } from "../modulos/etiquetas/etiquetas.types.js";
import { marcacoesTypeDefs } from "../modulos/marcacoes/marcacoes.types.js";

export const typeDefs = [
  `#graphql
   scalar DateTime
   type Query { _health: Boolean! }
   extend type Query { totalEtiquetasEmitidas: Int! }
   type Mutation { _noop: Boolean }
   extend type Mutation {
     alterarMinhaFoto(fotoBase64: String): UsuarioTenant!
     alterarLogoGabinete(logoBase64: String): Tenant!
     definirPainelFila(bipFila: Boolean! vozFila: Boolean! fraseFila: String videoFilaAtivo: Boolean! videoFilaId: String): Tenant!
     definirMensagemAniversario(mensagem: String!): Tenant!
   }
   extend type UsuarioTenant { fotoUrl: String }
   extend type Tenant { logoUrl: String mensagemAniversario: String bipFila: Boolean! vozFila: Boolean! fraseFila: String videoFilaAtivo: Boolean! videoFilaId: String }
  `,
  authLegadoTypes,authTypeDefs,plataformaTypeDefs,equipeTypeDefs,pessoasTypeDefs,eventosTypeDefs,etiquetasTypeDefs,
  marcacoesTypeDefs,
];


