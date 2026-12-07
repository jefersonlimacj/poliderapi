import { GraphQLError, GraphQLScalarType, Kind } from "graphql";
function parseDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))
        throw new GraphQLError("DateTime deve ser ISO 8601 com fuso horário");
    const d = new Date(value);
    if (Number.isNaN(d.getTime()))
        throw new GraphQLError("DateTime inválido");
    return d;
}
export const DateTime = new GraphQLScalarType({
    name: "DateTime",
    description: "ISO 8601 com fuso horário explícito, por exemplo 2026-10-24T14:30:00Z",
    serialize(value) {
        if (!(value instanceof Date) || Number.isNaN(value.getTime()))
            throw new GraphQLError("Data inválida na resposta");
        return value.toISOString();
    },
    parseValue: parseDate,
    parseLiteral(ast) {
        if (ast.kind !== Kind.STRING)
            throw new GraphQLError("DateTime precisa ser texto");
        return parseDate(ast.value);
    },
});
//# sourceMappingURL=scalars.js.map