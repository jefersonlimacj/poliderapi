import "dotenv/config";
import { ApolloServer } from "@apollo/server";
import { unwrapResolverError } from "@apollo/server/errors";
import { startStandaloneServer } from "@apollo/server/standalone";
import { typeDefs, resolvers } from "./graphql/index.js";
import { criarContexto } from "./graphql/context.js";
const server = new ApolloServer({
    typeDefs,
    resolvers,
    includeStacktraceInErrorResponses: false,
    formatError(formatted, error) {
        if (formatted.extensions?.code !== "INTERNAL_SERVER_ERROR")
            return formatted;
        const original = unwrapResolverError(error);
        const codigo = original instanceof Error && "code" in original ? original.code :
            original instanceof Error && "errorCode" in original ? original.errorCode : undefined;
        if (codigo === "P1001" || codigo === "P1002") {
            console.error("Falha de conexão do Prisma:", codigo);
            return { message: "Banco de dados indisponível.", extensions: { code: "SERVICE_UNAVAILABLE" } };
        }
        if (codigo === "P2021" || codigo === "P2022") {
            console.error("Estrutura do banco incompatível com a API:", codigo, formatted.path?.join("."));
            return { message: "A estrutura do banco precisa ser atualizada para esta versão da API.", extensions: { code: "SERVICE_UNAVAILABLE" } };
        }
        console.error("Falha interna no GraphQL:", original instanceof Error ? original.name : "Erro desconhecido", codigo ?? "");
        return { message: "Não foi possível concluir a operação.", extensions: { code: "INTERNAL_SERVER_ERROR" } };
    },
});
const { url } = await startStandaloneServer(server, {
    listen: {
        host: process.env.HOST || "127.0.0.1",
        port: Number(process.env.PORT) || 4000,
    },
    context: async ({ req }) => criarContexto(req.headers.authorization),
});
console.log(`🚀 GraphQL disponível em ${url}`);
//# sourceMappingURL=server.js.map