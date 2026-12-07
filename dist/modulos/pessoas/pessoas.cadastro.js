import { Prisma } from "../../generated/prisma/client.js";
import { emailNormalizado, erro, texto } from "../../graphql/helpers.js";
import { prisma } from "../../lib/prisma.js";
const camposComLimite = {
    telefone: 30, telefoneSecundario: 30, bairro: 100, municipio: 100, rg: 30,
    numeroSus: 15, tituloEleitor: 12, logradouro: 255, numeroEndereco: 30, cep: 9,
};
const rotulos = {
    nome: "Nome completo", telefone: "Telefone", telefoneSecundario: "Contato 2", email: "E-mail",
    dataNascimento: "Data de nascimento", rg: "RG", numeroSus: "Número do SUS", tituloEleitor: "Título de eleitor",
    logradouro: "Rua", numeroEndereco: "Número", bairro: "Bairro", municipio: "Cidade", cep: "CEP",
    liderancaId: "Liderança",
};
export function camposObrigatoriosPessoa(config, plano) {
    if (!Array.isArray(config)) {
        const exigeLideranca = plano.exigeLideranca || [plano.codigo, plano.nome].some(valor => /^(plus|pro)$/i.test(valor.trim()));
        return plano.permiteLiderancas && exigeLideranca ? ["nome", "liderancaId"] : ["nome"];
    }
    return config.filter((campo) => typeof campo === "string" && Object.hasOwn(rotulos, campo) && (campo !== "liderancaId" || plano.permiteLiderancas));
}
export async function regrasCadastroPessoa(tenantId, db = prisma) {
    const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, include: { plano: true } });
    return { plano: tenant.plano, obrigatorios: camposObrigatoriosPessoa(tenant.camposObrigatoriosPessoa, tenant.plano) };
}
export function validarCamposPessoa(dados, campos) {
    const ausentes = campos.filter(campo => {
        const valor = dados[campo];
        return valor == null || (typeof valor === "string" && !valor.trim());
    });
    if (ausentes.length)
        erro("Preencha os campos obrigatórios: " + ausentes.map(campo => rotulos[campo]).join(", "));
}
export function cpfNormalizado(valor) {
    if (!valor?.trim())
        return erro("Informe o CPF");
    const cpf = valor.replace(/[.\s-]/g, "");
    if (!/^\d{11}$/.test(cpf))
        return erro("O CPF deve ter 11 dígitos");
    return cpf;
}
export async function cpfsPendentes(tx, tenantId, cpfs, excetoPessoaId) {
    if (!cpfs.length)
        return [];
    const excluir = excetoPessoaId === undefined
        ? Prisma.empty
        : Prisma.sql `AND id <> ${excetoPessoaId}`;
    return tx.$queryRaw `
    SELECT DISTINCT regexp_replace(cpf, '[.[:space:]-]', '', 'g') AS cpf
    FROM "Pessoa"
    WHERE "tenantId" = ${tenantId} AND "cpfNormalizado" IS NULL
          AND regexp_replace(cpf, '[.[:space:]-]', '', 'g') IN (${Prisma.join(cpfs)})
          ${excluir}
  `;
}
export async function verificarCpfDisponivel(tx, tenantId, cpf, pessoaId) {
    const existente = await tx.pessoa.findUnique({
        where: { tenantId_cpfNormalizado: { tenantId, cpfNormalizado: cpf } }, select: { id: true },
    });
    if (existente && existente.id !== pessoaId)
        erro("Já existe uma pessoa com este CPF no gabinete", "CONFLICT");
    if ((await cpfsPendentes(tx, tenantId, [cpf], pessoaId)).length)
        erro("Este CPF também aparece em outro cadastro pendente. Confira o CPF dos dois cadastros.", "CONFLICT");
}
export function cadastroNormalizado(input) {
    const campos = Object.keys(camposComLimite);
    const normalizado = {};
    for (const chave of campos) {
        const valor = input[chave];
        if (valor !== undefined)
            normalizado[chave] = valor?.trim() ? texto(valor, chave, camposComLimite[chave]) : null;
    }
    return {
        ...normalizado,
        ...(input.nome !== undefined ? { nome: texto(input.nome, "Nome", 150) } : {}),
        ...(input.email !== undefined ? { email: input.email?.trim() ? emailNormalizado(input.email) : null } : {}),
    };
}
export function dadosCadastroPessoa({ nome, dataNascimento, ...input }) {
    return {
        ...cadastroNormalizado(input),
        ...(nome !== undefined ? { nome: nome?.trim() ? texto(nome, "Nome", 150) : "" } : {}),
        ...(dataNascimento !== undefined ? { dataNascimento } : {}),
    };
}
//# sourceMappingURL=pessoas.cadastro.js.map