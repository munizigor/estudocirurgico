// Contas com dias do calendário, no formato AAAA-MM-DD.
// Tudo é feito em UTC a partir das partes da data, então fuso e horário de verão não mudam o resultado.

const MS_DIA = 86400000;
const FORMATO = /^(\d{4})-(\d{2})-(\d{2})$/;

// As mesmas poucas datas são convertidas milhares de vezes por cálculo, então as duas conversões têm cache.
// O cache só guarda o resultado de uma conta que não depende de nada além do texto, e é esvaziado quando passa do limite.
const LIMITE_DO_CACHE = 100000;
const numeros = new Map();
const textos = new Map();

// Número do dia desde 1970-01-01. Devolve NaN quando a data não existe.
export function numeroDoDia(iso) {
  const chave = typeof iso === "string" ? iso : String(iso);
  let v = numeros.get(chave);
  if (v !== undefined) return v;
  const m = FORMATO.exec(chave);
  if (!m) v = NaN;
  else {
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    v = new Date(ms).toISOString().slice(0, 10) === chave ? ms / MS_DIA : NaN;
  }
  if (numeros.size >= LIMITE_DO_CACHE) numeros.clear();
  numeros.set(chave, v);
  return v;
}

export function dataDoNumero(n) {
  let v = textos.get(n);
  if (v === undefined) {
    v = new Date(n * MS_DIA).toISOString().slice(0, 10);
    if (textos.size >= LIMITE_DO_CACHE) textos.clear();
    textos.set(n, v);
  }
  return v;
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
