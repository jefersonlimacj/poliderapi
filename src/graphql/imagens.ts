import { erro } from "./helpers.js";

const limiteBytes = 100 * 1024;

export function imagemJpeg(base64: string) {
  if (base64.length > Math.ceil(limiteBytes / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64))
    return erro("Envie uma imagem JPEG compactada de até 100 KB.");
  const dados = Buffer.from(base64, "base64");
  if (dados.length < 12 || dados.length > limiteBytes || dados.toString("base64") !== base64 ||
      dados.readUInt16BE(0) !== 0xffd8 || dados.readUInt16BE(dados.length - 2) !== 0xffd9)
    return erro("Imagem JPEG inválida.");

  // O canvas produz JPEG de 8 bits. Valide as dimensões antes de aceitar os bytes.
  let dimensoesValidas = false;
  for (let indice = 2; indice + 4 <= dados.length;) {
    if (dados[indice] !== 0xff) break;
    if (dados[indice + 1] === 0xff) { indice++; continue; }
    const marcador = dados[indice + 1];
    const tamanho = dados.readUInt16BE(indice + 2);
    if (tamanho < 2 || indice + tamanho + 2 >= dados.length) break;
    if (marcador === 0xc0 || marcador === 0xc2) {
      if (tamanho < 11 || dados[indice + 4] !== 8) break;
      const altura = dados.readUInt16BE(indice + 5);
      const largura = dados.readUInt16BE(indice + 7);
      dimensoesValidas = largura > 0 && altura > 0 && largura <= 640 && altura <= 640;
    }
    if (marcador === 0xda && dimensoesValidas) return dados;
    indice += tamanho + 2;
  }
  return erro("Imagem JPEG inválida ou com dimensões acima de 640 pixels.");
}

export function urlImagem(imagem: { dados: Uint8Array } | null) {
  return imagem ? "data:image/jpeg;base64," + Buffer.from(imagem.dados).toString("base64") : null;
}
