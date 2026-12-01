// Contas com dias do calendário, no formato AAAA-MM-DD.
// Tudo é feito em UTC a partir das partes da data, então fuso e horário de verão não mudam o resultado.

const MS_DIA = 86400000;
const FORMATO = /^(\d{4})-(\d{2})-(\d{2})$/;

// Número do dia desde 1970-01-01. Devolve NaN quando a data não existe.
export function numeroDoDia(iso) {
  const m = FORMATO.exec(String(iso));
  if (!m) return NaN;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return new Date(ms).toISOString().slice(0, 10) === iso ? ms / MS_DIA : NaN;
}

export function dataDoNumero(n) {
  return new Date(n * MS_DIA).toISOString().slice(0, 10);
}

export function dataValida(iso) {
  return typeof iso === "string" && !Number.isNaN(numeroDoDia(iso));
}

export function somaDias(iso, n) {
  return dataDoNumero(numeroDoDia(iso) + n);
}

// Dias de a até b. Positivo quando b vem depois.
export function difDias(a, b) {
  return numeroDoDia(b) - numeroDoDia(a);
}

export function maisTarde(a, b) {
  return a > b ? a : b;
}

// Segunda-feira da semana da data. A semana vai de segunda a domingo.
export function inicioDaSemana(iso) {
  const n = numeroDoDia(iso);
  // 1970-01-01 foi uma quinta-feira, então (n + 3) % 7 é 0 na segunda-feira.
  return dataDoNumero(n - (((n + 3) % 7) + 7) % 7);
}
