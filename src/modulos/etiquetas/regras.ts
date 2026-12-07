import { erro } from "../../graphql/helpers.js";
import type { StatusAtendimento } from "../../generated/prisma/enums.js";
export type Tipo = "ATENDIMENTO"|"SOLICITACAO"|"AGENDAMENTO"|"PARTICIPACAO";
export const statusAbertosAtendimento: StatusAtendimento[] = ["RECEBIDO", "EM_ATENDIMENTO"];
export const fluxos: Record<Tipo,Record<string,string[]>>={
  ATENDIMENTO: {
    RECEBIDO:["EM_ATENDIMENTO","ATENDIDO","NAO_ATENDIDO","CANCELADO"],
    EM_ATENDIMENTO:["ATENDIDO","NAO_ATENDIDO","CANCELADO"],
    ATENDIDO:[], NAO_ATENDIDO:[], CANCELADO:[],
  },
  SOLICITACAO: {
    RECEBIDA:["EM_ANALISE","AGUARDANDO_RESPOSTA","SOLUCIONADA","SEM_SOLUCAO","CANCELADA"],
    EM_ANALISE:["AGUARDANDO_RESPOSTA","SOLUCIONADA","SEM_SOLUCAO","CANCELADA"],
    AGUARDANDO_RESPOSTA:["EM_ANALISE","SOLUCIONADA","SEM_SOLUCAO","CANCELADA"],
    SOLUCIONADA:[],SEM_SOLUCAO:[],CANCELADA:[],
  },
  AGENDAMENTO: {
    SOLICITADO:["AGENDADO","CANCELADO"],
    AGENDADO:["CONFIRMADO","REALIZADO","NAO_COMPARECEU","CANCELADO"],
    CONFIRMADO:["REALIZADO","NAO_COMPARECEU","CANCELADO"],
    REALIZADO:[],NAO_COMPARECEU:[],CANCELADO:[],
  },
  PARTICIPACAO: {
    INSCRITO:["CONFIRMADO","RECUSADO","CANCELADO"],
    CONVIDADO:["CONFIRMADO","RECUSADO","CANCELADO"],
    CONFIRMADO:["PRESENTE","AUSENTE","RECUSADO","CANCELADO"],
    RECUSADO:[],PRESENTE:[],AUSENTE:[],CANCELADO:[],
  },
};
export function validarTransicao(tipo:Tipo,anterior:string,proximo:string) {
  if (!fluxos[tipo][anterior]?.includes(proximo)) return erro(`Transição inválida: ${tipo}: ${anterior} -> ${proximo}`);
}
