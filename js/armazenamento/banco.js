// Acesso ao IndexedDB. Cada entidade do diário fica num armazém próprio, com o id como chave,
// e um armazém "meta" guarda a configuração do aparelho. Só o que mudou é regravado.

import { COLECOES } from "../nucleo/modelo.js";

export const NOME_DO_BANCO = "qr-caderno";
const VERSAO = 1;
const ARMAZENS = [...COLECOES, "meta"];

export function abrirBanco(idb) {
  return new Promise((resolve, reject) => {
    let pedido;
    try {
      pedido = idb.open(NOME_DO_BANCO, VERSAO);
    } catch (e) {
      reject(e);
      return;
    }
    pedido.onupgradeneeded = () => {
      const db = pedido.result;
      for (const nome of COLECOES) if (!db.objectStoreNames.contains(nome)) db.createObjectStore(nome, { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "chave" });
    };
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
    pedido.onblocked = () => reject(new Error("O banco está aberto em outra aba com uma versão antiga."));
  });
}

// Lê tudo de uma vez. O resultado tem uma lista por entidade e o objeto "meta" com chave e valor.
export function carregarTudo(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ARMAZENS, "readonly");
    const listas = {};
    for (const nome of ARMAZENS) {
      const pedido = tx.objectStore(nome).getAll();
      pedido.onsuccess = () => { listas[nome] = pedido.result; };
    }
    tx.oncomplete = () => {
      const meta = {};
      for (const m of listas.meta) meta[m.chave] = m.valor;
      const saida = { meta };
      for (const nome of COLECOES) saida[nome] = listas[nome];
      resolve(saida);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("A gravação foi cancelada."));
  });
}

// Grava e remove numa única transação: ou tudo entra, ou nada muda.
// gravar e remover são objetos { armazem: [...] }, e remover traz ids.
export function gravarAlteracoes(db, { gravar = {}, remover = {} }) {
  return new Promise((resolve, reject) => {
    const nomes = [...new Set([...Object.keys(gravar), ...Object.keys(remover)])];
    if (!nomes.length) {
      resolve();
      return;
    }
    const tx = db.transaction(nomes, "readwrite");
    for (const nome of nomes) {
      const armazem = tx.objectStore(nome);
      for (const e of gravar[nome] || []) armazem.put(e);
      for (const id of remover[nome] || []) armazem.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("A gravação foi cancelada."));
  });
}

// Lê uma chave só do armazém meta.
export function lerMeta(db, chave) {
  return new Promise((resolve, reject) => {
    const pedido = db.transaction("meta", "readonly").objectStore("meta").get(chave);
    pedido.onsuccess = () => resolve(pedido.result ? pedido.result.valor : null);
    pedido.onerror = () => reject(pedido.error);
  });
}
