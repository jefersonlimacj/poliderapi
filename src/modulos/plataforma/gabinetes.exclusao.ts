import argon2 from "argon2";
import type { Contexto } from "../../graphql/context.js";
import { plataforma } from "../../graphql/guards.js";
import { erro, id, transacaoSerializavel } from "../../graphql/helpers.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";

type ConfirmarAcaoGabineteInput = {
  tenantId: string;
  slug: string;
  senha: string;
};

export async function executarAcaoGabinete(
  ctx: Contexto,
  input: ConfirmarAcaoGabineteInput,
  acao: "limpar" | "excluir",
) {
  const owner = plataforma(ctx, true);
  const tenantId = id(input.tenantId);
  const conta = await prisma.usuarioPlataforma.findFirst({
    where: { id: owner.id, papel: "OWNER", ativo: true },
    select: { senhaHash: true },
  });

  if (!conta || !await argon2.verify(conta.senhaHash, input.senha).catch(() => false)) {
    return erro("Senha do Owner incorreta ou acesso revogado", "FORBIDDEN");
  }

  return transacaoSerializavel(async tx => {
    const [ownerAtual] = await tx.$queryRaw<{ senhaHash: string }[]>`
      SELECT "senhaHash" FROM "UsuarioPlataforma"
      WHERE id = ${owner.id} AND papel = 'OWNER' AND ativo
      FOR SHARE
    `;
    if (ownerAtual?.senhaHash !== conta.senhaHash) {
      return erro("A confirmação expirou. Tente novamente", "FORBIDDEN");
    }

    const [gabinete] = await tx.$queryRaw<{ slug: string }[]>`
      SELECT slug FROM "Tenant" WHERE id = ${tenantId} FOR UPDATE
    `;
    if (!gabinete) return erro("Gabinete não encontrado", "NOT_FOUND");
    if (gabinete.slug !== input.slug) return erro("Digite o slug exato do gabinete");

    const where = { tenantId };
    // Exclua os registros dependentes antes dos registros referenciados.
    await tx.marcacao.deleteMany({ where });
    await tx.participacaoAtividadeEvento.deleteMany({ where });
    await tx.anotacaoPrivadaEtiqueta.deleteMany({ where });
    await tx.historicoEtiqueta.deleteMany({ where });
    await tx.etiquetaParticipacao.deleteMany({ where });
    await tx.etiquetaAtendimento.deleteMany({ where });
    await tx.etiquetaSolicitacao.deleteMany({ where });
    await tx.etiquetaAgendamento.deleteMany({ where });
    await tx.etiqueta.updateMany({
      where: { tenantId, etiquetaOrigemId: { not: null } },
      data: { etiquetaOrigemId: null },
    });
    await tx.etiqueta.deleteMany({ where });
    await tx.atividadeEvento.deleteMany({ where });
    await tx.evento.deleteMany({ where });
    await tx.vinculoFlagPessoa.deleteMany({ where });
    await tx.flagPessoa.deleteMany({ where });
    await tx.acessoPessoa.deleteMany({ where });
    await tx.pessoa.deleteMany({ where });
    await tx.lideranca.deleteMany({ where });
    await tx.usuarioTenant.deleteMany({ where });
    await tx.especialidadeMarcacao.deleteMany({ where });
    await tx.medico.deleteMany({ where });
    await tx.sequenciaProtocolo.deleteMany({ where });

    if (acao === "excluir") {
      await tx.licencaTenant.deleteMany({ where });
      await tx.tenant.delete({ where: { id: tenantId } });
    } else {
      await tx.tenant.update({
        where: { id: tenantId },
        data: { emailContato: null, telefoneContato: null, camposObrigatoriosPessoa: Prisma.DbNull },
      });
    }
    return true;
  }, 120_000);
}
