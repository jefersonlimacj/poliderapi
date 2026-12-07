import "dotenv/config";
import argon2 from "argon2";
import { validarNovaSenha } from "../src/graphql/helpers.js";
import { prisma } from "../src/lib/prisma.js";

async function criarPrimeiroOwner() {
  const email = process.env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  const senha = process.env.BOOTSTRAP_OWNER_PASSWORD;
  const nome = process.env.BOOTSTRAP_OWNER_NOME?.trim();

  if (!email || !senha || !nome) {
    throw new Error("Configure os dados do OWNER no .env");
  }

  if (nome.length > 150 || email.length > 255) {
    throw new Error("Nome ou e-mail fora dos limites permitidos");
  }
  const owner = await prisma.$transaction(async (tx) => {
    const existente = await tx.usuarioPlataforma.findFirst({
      where: { papel: "OWNER" },
      select: { id: true },
    });

    if (existente) return null;

    validarNovaSenha(senha);
    const senhaHash = await argon2.hash(senha, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    return tx.usuarioPlataforma.create({
      data: { nome, email, senhaHash, papel: "OWNER", ativo: true },
      select: { id: true },
    });
  }, { isolationLevel: "Serializable" });

  console.log(owner ? "OWNER principal criado." : "Já existe um OWNER cadastrado.");
}

criarPrimeiroOwner()
  .catch((erro) => {
    console.error("Falha na inicialização:", erro);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
