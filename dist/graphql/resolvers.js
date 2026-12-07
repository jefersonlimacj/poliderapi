import { authResolvers as authLegado } from "./models/auth/auth.resolvers.js";
import { DateTime } from "./scalars.js";
import { authResolvers } from "../modulos/auth/auth.resolvers.js";
import { plataformaResolvers } from "../modulos/plataforma/plataforma.resolvers.js";
import { equipeResolvers } from "../modulos/equipe/equipe.resolvers.js";
import { pessoasResolvers } from "../modulos/pessoas/pessoas.resolvers.js";
import { eventosResolvers } from "../modulos/eventos/eventos.resolvers.js";
import { etiquetasResolvers } from "../modulos/etiquetas/etiquetas.resolvers.js";
import { marcacoesResolvers } from "../modulos/marcacoes/marcacoes.resolvers.js";
export const resolvers = {
    DateTime,
    Query: {
        _health: () => true,
        ...plataformaResolvers.Query,
        ...equipeResolvers.Query,
        ...pessoasResolvers.Query,
        ...eventosResolvers.Query,
        ...etiquetasResolvers.Query,
        ...marcacoesResolvers.Query,
    },
    Mutation: {
        _noop: () => true,
        ...authResolvers.Mutation, ...authLegado.Mutation,
        ...plataformaResolvers.Mutation,
        ...equipeResolvers.Mutation,
        ...pessoasResolvers.Mutation,
        ...eventosResolvers.Mutation,
        ...etiquetasResolvers.Mutation,
        ...marcacoesResolvers.Mutation,
    },
    Tenant: plataformaResolvers.Tenant,
    UsuarioPlataforma: plataformaResolvers.UsuarioPlataforma,
    Pessoa: pessoasResolvers.Pessoa,
    Lideranca: pessoasResolvers.Lideranca,
    Evento: eventosResolvers.Evento,
    Etiqueta: etiquetasResolvers.Etiqueta,
    EtiquetaAtendimento: etiquetasResolvers.EtiquetaAtendimento,
    EtiquetaParticipacao: etiquetasResolvers.EtiquetaParticipacao,
};
//# sourceMappingURL=resolvers.js.map