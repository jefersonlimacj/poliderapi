import { CsvError, parse } from "csv-parse/sync";
import { GraphQLError } from "graphql";
import { diaGabinete } from "../../graphql/gabinete.js";
import { equipe } from "../../graphql/guards.js";
import { erro, id, seguro, transacaoSerializavel } from "../../graphql/helpers.js";
import { prisma } from "../../lib/prisma.js";
import { cpfNormalizado, cpfsPendentes, dadosCadastroPessoa, regrasCadastroPessoa, validarCamposPessoa } from "./pessoas.cadastro.js";
const limiteLinhas = 5_000;
const limiteBytes = 2 * 1024 * 1024;
const tamanhoLote = 250;
const titulosCadastro = {
    nome: "Nome completo", telefone: "Telefone", telefoneSecundario: "Contato 2",
    email: "E-mail", dataNascimento: "Data de nascimento", cpf: "CPF", rg: "RG",
    numeroSus: "Número do SUS", tituloEleitor: "Título de eleitor", logradouro: "Rua",
    numeroEndereco: "Número", bairro: "Bairro", municipio: "Cidade", cep: "CEP",
};
const titulos = { ...titulosCadastro, lideranca: "Liderança", ativo: "Ativo" };
const colunas = Object.keys(titulos);
const camposCadastro = Object.keys(titulosCadastro);
const selecaoCadastro = Object.fromEntries(camposCadastro.map(campo => [campo, true]));
const selecaoImportacao = { ...selecaoCadastro, id: true, ativo: true, liderancaId: true, cpfNormalizado: true };
const aliases = new Map([
    ["contato", "telefone"], ["contatoprincipal", "telefone"], ["telefone2", "telefoneSecundario"],
    ["nascimento", "dataNascimento"], ["sus", "numeroSus"], ["cns", "numeroSus"],
    ["titulo", "tituloEleitor"], ["endereco", "logradouro"], ["cidade", "municipio"],
    ["nomelideranca", "lideranca"], ["status", "ativo"],
]);
for (const coluna of colunas) {
    aliases.set(chaveCabecalho(coluna), coluna);
    aliases.set(chaveCabecalho(titulos[coluna]), coluna);
}
function chaveCabecalho(valor) {
    return valor.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function celulaCsv(valor) {
    // Planilhas interpretam determinados prefixos mesmo em CSV com aspas.
    const texto = /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u.test(valor) ? "\t" + valor : valor;
    return '"' + texto.replaceAll('"', '""') + '"';
}
const cabecalho = "\uFEFF" + colunas.map(coluna => celulaCsv(titulos[coluna])).join(";") + "\r\n";
export async function exportarPessoasCsv(_, { modelo }, ctx) {
    const { tenantId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
    if (modelo)
        return cabecalho;
    const pessoas = await prisma.pessoa.findMany({
        where: { tenantId },
        select: { ...selecaoCadastro, cpfNormalizado: true, ativo: true, lideranca: { select: { nome: true } } },
        orderBy: { id: "asc" },
    });
    const linhas = pessoas.map(pessoa => {
        const valores = {
            ...pessoa, cpf: (pessoa.cpfNormalizado ?? pessoa.cpf)?.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"),
            dataNascimento: pessoa.dataNascimento?.toISOString().slice(0, 10),
            ativo: pessoa.ativo ? "Sim" : "Não", lideranca: pessoa.lideranca?.nome,
        };
        return colunas.map(coluna => celulaCsv(valores[coluna] ?? "")).join(";") + "\r\n";
    });
    return cabecalho + linhas.join("");
}
function lerCsv(csv) {
    if (Buffer.byteLength(csv, "utf8") > limiteBytes)
        return erro("O arquivo CSV pode ter até 2 MB");
    if (csv.includes("\u0000"))
        return erro("Salve o arquivo como CSV UTF-8");
    const cabecalhoSemAspas = (csv.trimStart().split(/\r\n|\n|\r/, 1)[0] ?? "")
        .replace(/"(?:""|[^"])*"/g, "");
    const delimiter = cabecalhoSemAspas.includes(";") ? ";" : cabecalhoSemAspas.includes("\t") ? "\t" : ",";
    let registros;
    try {
        // A tipagem do parser síncrono não distingue o retorno com info habilitado.
        registros = parse(csv, {
            bom: true, delimiter, skip_empty_lines: true, trim: true, relax_column_count: true,
            info: true, max_record_size: 8192, to: limiteLinhas + 2,
        });
    }
    catch (falha) {
        if (!(falha instanceof CsvError))
            throw falha;
        const linha = typeof falha.lines === "number" ? " na linha " + falha.lines : "";
        return erro("CSV inválido" + linha + ". Confira as aspas, os separadores e o tamanho dos campos.");
    }
    const [primeira, ...dados] = registros;
    if (!primeira || !dados.length)
        return erro("O CSV precisa ter um cabeçalho e pelo menos uma pessoa");
    if (dados.length > limiteLinhas)
        return erro("Divida a importação em arquivos de até 5.000 registros");
    const colunasEncontradas = primeira.record.map(valor => aliases.get(chaveCabecalho(valor)));
    const reconhecidas = colunasEncontradas.filter(coluna => coluna !== undefined);
    if (!reconhecidas.includes("cpf"))
        return erro("Inclua a coluna CPF no CSV");
    if (new Set(reconhecidas).size !== reconhecidas.length)
        return erro("O CSV tem colunas de cadastro repetidas");
    const colunasIgnoradas = primeira.record.filter((valor, indice) => valor.trim() && !colunasEncontradas[indice]);
    const linhas = dados.filter(({ record }) => record.some(valor => valor.trim()));
    if (!linhas.length)
        return erro("Inclua pelo menos uma pessoa no CSV");
    return { colunasEncontradas, colunasIgnoradas, linhas };
}
function nascimento(valor, hoje) {
    if (!valor)
        return null;
    const iso = valor.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith("0000"))
        return erro("Informe a data de nascimento como DD/MM/AAAA ou AAAA-MM-DD");
    const data = new Date(iso + "T00:00:00Z");
    if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== iso)
        return erro("Data de nascimento inválida");
    if (iso > hoje)
        return erro("Data de nascimento não pode estar no futuro");
    return data;
}
function situacao(valor) {
    const chave = valor.toLowerCase();
    if (["ativo", "sim", "true", "1"].includes(chave))
        return true;
    if (["inativo", "não", "nao", "false", "0"].includes(chave))
        return false;
    return erro("Preencha Ativo com Sim ou Não");
}
function mesmoValor(atual, novo) {
    return atual instanceof Date && novo instanceof Date ? atual.getTime() === novo.getTime() : atual === novo;
}
function chaveLideranca(nome) {
    return nome.trim().normalize("NFC").toLowerCase();
}
async function prepararImportacao(tx, tenantId, linhas, padraoId, falhasCsv) {
    const { plano, obrigatorios } = await regrasCadastroPessoa(tenantId, tx);
    const liderancas = plano.permiteLiderancas ? await tx.lideranca.findMany({
        where: { tenantId }, select: { id: true, nome: true },
    }) : [];
    if (padraoId !== null && !liderancas.some(lideranca => lideranca.id === padraoId))
        return erro("A liderança padrão precisa pertencer ao gabinete e estar disponível no plano");
    const porNome = new Map();
    for (const lideranca of liderancas) {
        const nome = chaveLideranca(lideranca.nome);
        porNome.set(nome, porNome.has(nome) ? null : lideranca.id);
    }
    const cpfs = [...new Set(linhas.map(pessoa => pessoa.cpf))];
    const existentes = cpfs.length
        ? await tx.pessoa.findMany({ where: { tenantId, cpfNormalizado: { in: cpfs } }, select: selecaoImportacao })
        : [];
    const porCpf = new Map(existentes.map(pessoa => [pessoa.cpfNormalizado, pessoa]));
    const pendentes = new Set((await cpfsPendentes(tx, tenantId, cpfs)).map(pessoa => pessoa.cpf));
    const processados = new Set();
    const novas = [];
    const alteracoes = [];
    const falhas = [...falhasCsv];
    let semAlteracao = 0;
    let variacaoAtivas = 0;
    for (const { linha, cpf, cadastro, lideranca, ativo } of linhas) {
        if (processados.has(cpf)) {
            falhas.push({ linha, mensagem: "O CPF já aparece em outra linha do arquivo" });
            continue;
        }
        processados.add(cpf);
        const atual = porCpf.get(cpf);
        try {
            if (pendentes.has(cpf))
                erro("Este CPF está em um cadastro pendente. Confira e salve o CPF em Pessoas antes de importar.");
            if (lideranca && !plano.permiteLiderancas)
                erro("Deixe a liderança vazia para o plano deste gabinete");
            const liderancaId = lideranca ? porNome.get(chaveLideranca(lideranca)) : atual?.liderancaId ?? padraoId;
            if (lideranca && liderancaId == null)
                erro(liderancaId === null
                    ? "Há mais de uma liderança com esse nome. Use a liderança padrão com a célula vazia."
                    : "Liderança não encontrada no gabinete");
            const dados = { ...cadastro, liderancaId: liderancaId ?? null, ativo: ativo ?? atual?.ativo ?? true };
            validarCamposPessoa({ ...atual, ...dados }, obrigatorios);
            variacaoAtivas += Number(dados.ativo) - Number(atual?.ativo ?? false);
            if (!atual) {
                novas.push({ ...dados, tenantId, cpf });
            }
            else if (Object.entries(dados).some(([campo, valor]) => !mesmoValor(atual[campo], valor))) {
                alteracoes.push({ ...atual, ...dados });
            }
            else {
                semAlteracao++;
            }
        }
        catch (falha) {
            if (!(falha instanceof GraphQLError))
                throw falha;
            falhas.push({ linha, mensagem: falha.message });
        }
    }
    if (plano.limitePessoas !== null && variacaoAtivas > 0) {
        const ativas = await tx.pessoa.count({ where: { tenantId, ativo: true } });
        const vagas = Math.max(0, plano.limitePessoas - ativas);
        if (variacaoAtivas > vagas)
            falhas.push({ linha: null, mensagem: "O lote acrescentaria " + variacaoAtivas
                    + " pessoas ativas e o plano oferece " + vagas + " vagas" });
    }
    return { novas, alteracoes, semAlteracao, falhas };
}
async function atualizarLote(tx, tenantId, lote) {
    const dados = JSON.stringify(lote.map(pessoa => ({
        ...pessoa, dataNascimento: pessoa.dataNascimento?.toISOString().slice(0, 10) ?? null,
    })));
    return tx.$executeRaw `
    UPDATE "Pessoa" AS pessoa
    SET
      (nome, telefone, "telefoneSecundario", email, "dataNascimento", rg,
       "numeroSus", "tituloEleitor", logradouro, "numeroEndereco", bairro, municipio, cep, "liderancaId", ativo) =
      (d.nome, d.telefone, d."telefoneSecundario", d.email, d."dataNascimento", d.rg,
       d."numeroSus", d."tituloEleitor", d.logradouro, d."numeroEndereco", d.bairro, d.municipio, d.cep, d."liderancaId", d.ativo),
      "atualizadoEm" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
    FROM jsonb_to_recordset(${dados}::jsonb) AS d(
      id integer, nome text, telefone text, "telefoneSecundario" text, email text, "dataNascimento" date, rg text,
      "numeroSus" text, "tituloEleitor" text, logradouro text, "numeroEndereco" text, bairro text, municipio text,
      cep text, "liderancaId" integer, ativo boolean
    )
    WHERE pessoa."tenantId" = ${tenantId} AND pessoa.id = d.id
  `;
}
export async function importarPessoasCsv(_, args, ctx) {
    const { tenantId } = equipe(ctx, ["LIDER", "COORDENADOR"]);
    const { colunasEncontradas, colunasIgnoradas, linhas } = lerCsv(args.csv);
    const padraoId = args.liderancaPadraoId == null ? null : id(args.liderancaPadraoId);
    const hoje = diaGabinete();
    const pessoas = [];
    const falhasCsv = [];
    let cpfsComZeroRestaurado = 0;
    for (const { record, info } of linhas) {
        const linha = info.lines;
        try {
            if (record.length !== colunasEncontradas.length)
                erro("A quantidade de colunas difere do cabeçalho");
            const valores = {};
            colunasEncontradas.forEach((coluna, indice) => {
                const valor = record[indice]?.trim();
                if (coluna && valor)
                    valores[coluna] = valor;
            });
            const { cpf, dataNascimento, ativo, lideranca, ...campos } = valores;
            const cpfComDezDigitos = cpf !== undefined && /^\d{10}$/.test(cpf);
            if (cpfComDezDigitos && !args.recuperarZeroCpf)
                erro("CPF com 10 dígitos. Confira o número ou marque a opção de restaurar o zero inicial.");
            const cadastro = dadosCadastroPessoa({
                ...campos, ...(dataNascimento ? { dataNascimento: nascimento(dataNascimento, hoje) } : {}),
            });
            pessoas.push({ linha, cadastro, cpf: cpfNormalizado(cpfComDezDigitos ? "0" + cpf : cpf),
                ...(ativo ? { ativo: situacao(ativo) } : {}), ...(lideranca ? { lideranca } : {}) });
            if (cpfComDezDigitos)
                cpfsComZeroRestaurado++;
        }
        catch (falha) {
            if (!(falha instanceof GraphQLError))
                throw falha;
            falhasCsv.push({ linha, mensagem: falha.message });
        }
    }
    return seguro(() => transacaoSerializavel(async (tx) => {
        const { novas, alteracoes, semAlteracao, falhas } = await prepararImportacao(tx, tenantId, pessoas, padraoId, falhasCsv);
        let criadas = 0;
        let atualizadas = 0;
        if (args.confirmar && !falhas.length) {
            for (let inicio = 0; inicio < novas.length; inicio += tamanhoLote) {
                const lote = await tx.pessoa.createMany({ data: novas.slice(inicio, inicio + tamanhoLote) });
                criadas += lote.count;
            }
            for (let inicio = 0; inicio < alteracoes.length; inicio += tamanhoLote) {
                atualizadas += await atualizarLote(tx, tenantId, alteracoes.slice(inicio, inicio + tamanhoLote));
            }
        }
        falhas.sort((a, b) => (a.linha ?? 0) - (b.linha ?? 0));
        return { total: linhas.length, novas: novas.length, existentes: alteracoes.length + semAlteracao,
            criadas, atualizadas, semAlteracao, cpfsComZeroRestaurado,
            totalErros: falhas.length, erros: falhas.slice(0, 25), colunasIgnoradas };
    }));
}
//# sourceMappingURL=pessoas.transferencia.js.map