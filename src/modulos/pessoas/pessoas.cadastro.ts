import { Prisma, type Pessoa, type Plano, type SexoPessoa } from "../../generated/prisma/client.js";
import { emailNormalizado, erro, texto } from "../../graphql/helpers.js";
import { prisma } from "../../lib/prisma.js";

const camposComLimite = {
  telefone: 30, telefoneSecundario: 30, bairro: 100, municipio: 100, rg: 30,
  numeroSus: 15, tituloEleitor: 12, logradouro: 255, numeroEndereco: 30, cep: 9,
} as const;
type CamposComLimite = Partial<Record<keyof typeof camposComLimite, string | null>>;
export type PessoaInput = CamposComLimite & {
  sexo?: SexoPessoa | null; fotoBase64?: string | null;
  nome?: string | null; cpf?: string | null; email?: string | null; dataNascimento?: Date | null; liderancaId?: string | null;
};
const rotulos = {
  nome: "Nome completo", telefone: "Contato 1", telefoneSecundario: "Contato 2", email: "E-mail",
  dataNascimento: "Data de nascimento", rg: "RG", numeroSus: "Número do SUS", tituloEleitor: "Título de eleitor",
  logradouro: "Rua", numeroEndereco: "Número", bairro: "Bairro", municipio: "Cidade", cep: "CEP",
  liderancaId: "Liderança",
} as const;
export type CampoObrigatorioPessoa = keyof typeof rotulos;

type PlanoPessoa = Pick<Plano, "permiteLiderancas" | "exigeLideranca" | "codigo" | "nome">;

export function camposObrigatoriosPessoa(config: Prisma.JsonValue, plano: PlanoPessoa): CampoObrigatorioPessoa[] {
  if (!Array.isArray(config)) {
    const exigeLideranca = plano.exigeLideranca || [plano.codigo, plano.nome].some(valor => /^(plus|pro)$/i.test(valor.trim()));
    return plano.permiteLiderancas && exigeLideranca ? ["nome", "liderancaId"] : ["nome"];
  }
  return config.filter((campo): campo is CampoObrigatorioPessoa =>
    typeof campo === "string" && Object.hasOwn(rotulos, campo) && (campo !== "liderancaId" || plano.permiteLiderancas));
}

export async function regrasCadastroPessoa(tenantId: number, db: Prisma.TransactionClient = prisma) {
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, include: { plano: true } });
  return { plano: tenant.plano, obrigatorios: camposObrigatoriosPessoa(tenant.camposObrigatoriosPessoa, tenant.plano) };
}

export function validarCamposPessoa(dados: Partial<Pick<Pessoa, CampoObrigatorioPessoa>>, campos: CampoObrigatorioPessoa[]) {
  const ausentes = campos.filter(campo => {
    const valor = dados[campo];
    return valor == null || (typeof valor === "string" && !valor.trim());
  });
  if (ausentes.length) erro("Preencha os campos obrigatórios: " + ausentes.map(campo => rotulos[campo]).join(", "));
}

export function cpfNormalizado(valor: string | null | undefined) {
  if (!valor?.trim()) return erro("Informe o CPF");
  const cpf = valor.replace(/[.\s-]/g, "");
  if (!/^\d{11}$/.test(cpf)) return erro("O CPF deve ter 11 dígitos");
  return cpf;
}

export async function cpfsPendentes(
  tx: Prisma.TransactionClient, tenantId: number, cpfs: string[], excetoPessoaId?: number,
) {
  if (!cpfs.length) return [];
  const excluir = excetoPessoaId === undefined
    ? Prisma.empty
    : Prisma.sql`AND id <> ${excetoPessoaId}`;
  return tx.$queryRaw<{ cpf: string }[]>`
    SELECT DISTINCT regexp_replace(cpf, '[.[:space:]-]', '', 'g') AS cpf
    FROM "Pessoa"
    WHERE "tenantId" = ${tenantId} AND "cpfNormalizado" IS NULL
          AND regexp_replace(cpf, '[.[:space:]-]', '', 'g') IN (${Prisma.join(cpfs)})
          ${excluir}
  `;
}

export async function verificarCpfDisponivel(
  tx: Prisma.TransactionClient, tenantId: number, cpf: string, pessoaId?: number,
) {
  const existente = await tx.pessoa.findUnique({
    where: { tenantId_cpfNormalizado: { tenantId, cpfNormalizado: cpf } }, select: { id: true },
  });
  if (existente && existente.id !== pessoaId) erro("Já existe uma pessoa com este CPF no gabinete", "CONFLICT");
  if ((await cpfsPendentes(tx, tenantId, [cpf], pessoaId)).length)
    erro("Este CPF também aparece em outro cadastro pendente. Confira o CPF dos dois cadastros.", "CONFLICT");
}

export function cadastroNormalizado(input: Omit<PessoaInput, "nome"> & { nome?: string }) {
  const campos = Object.keys(camposComLimite) as (keyof typeof camposComLimite)[];
  const normalizado: CamposComLimite = {};
  for (const chave of campos) {
    const valor = input[chave];
    if (valor !== undefined)
      normalizado[chave] = valor?.trim() ? texto(valor, rotulos[chave], camposComLimite[chave]) : null;
  }
  return {
    ...normalizado,
    ...(input.nome !== undefined ? { nome: texto(input.nome, "Nome", 150) } : {}),
    ...(input.email !== undefined ? { email: input.email?.trim() ? emailNormalizado(input.email) : null } : {}),
  };
}

export function dadosCadastroPessoa({ nome, dataNascimento, sexo, ...input }: PessoaInput) {
  return {
    ...cadastroNormalizado(input),
    ...(nome !== undefined ? { nome: nome?.trim() ? texto(nome, "Nome", 150) : "" } : {}),
    ...(dataNascimento !== undefined ? { dataNascimento } : {}),
    ...(sexo !== undefined ? { sexo: sexo ?? "NAO_INFORMADO" as const } : {}),
  };
}
