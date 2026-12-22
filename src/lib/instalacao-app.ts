"use client";

import { useEffect, useSyncExternalStore } from "react";

type PedidoInstalacao = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let pedido: PedidoInstalacao | null = null;
let instalouNesteNavegador = false;
const ouvintes = new Set<() => void>();

function publicar() {
  ouvintes.forEach((ouvinte) => ouvinte());
}

function capturarInstalacao() {
  function aoOferecer(evento: Event) {
    if (/Android/i.test(navigator.userAgent)) evento.preventDefault();
    pedido = evento as PedidoInstalacao;
    publicar();
  }
  function aoInstalar() {
    pedido = null;
    instalouNesteNavegador = true;
    publicar();
  }
  window.addEventListener("beforeinstallprompt", aoOferecer);
  window.addEventListener("appinstalled", aoInstalar);
  return () => {
    window.removeEventListener("beforeinstallprompt", aoOferecer);
    window.removeEventListener("appinstalled", aoInstalar);
  };
}

export function CapturarInstalacao() {
  useEffect(capturarInstalacao, []);
  return null;
}

function assinar(ouvinte: () => void) {
  const modo = window.matchMedia("(display-mode: standalone)");
  ouvintes.add(ouvinte);
  modo.addEventListener("change", ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
    modo.removeEventListener("change", ouvinte);
  };
}

export function iOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function estaNoApp() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function tipoInstalacao() {
  if (estaNoApp() || instalouNesteNavegador) return "instalado";
  if (iOS()) return "ios";
  if (pedido) return "nativo";
  if (/Android/i.test(navigator.userAgent)) return "android";
  return null;
}

export function useInstalacao() {
  return useSyncExternalStore(assinar, tipoInstalacao, () => null);
}

export async function pedirInstalacao() {
  if (!pedido) return;
  const disponivel = pedido;
  pedido = null;
  try {
    await disponivel.prompt();
    if ((await disponivel.userChoice).outcome === "accepted") instalouNesteNavegador = true;
  } finally {
    publicar();
  }
}
