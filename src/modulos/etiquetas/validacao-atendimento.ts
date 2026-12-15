import type { Prisma } from "../../generated/prisma/client.js";
import { erro } from "../../graphql/helpers.js";

export async function validacaoLiberaDesdobramento(
  tx: Prisma.TransactionClient, tenantId: number, validadoEm: Date | null | undefined,
) {
  const gabinete = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId }, select: { exigeValidacaoAtendimento: true },
  });
  if (!gabinete.exigeValidacaoAtendimento) return false;
  if (!validadoEm) return erro("Aguarde a validação do líder para gerar registros a partir deste atendimento.", "FORBIDDEN");
  return true;
}
