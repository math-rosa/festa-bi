"use client";

import { TEMA } from "@/lib/tema";
import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { lerResposta } from "@/lib/cliente";
import { estaNoApp, iOS } from "@/lib/instalacao-app";

const rota = "/api/notificacoes";
const worker = "/notificacoes.js";

async function chamar(token: string, method: "POST" | "DELETE", dados: object, signal?: AbortSignal) {
  const resposta = await fetch(rota, {
    method,
    headers: { "x-token": token, "Content-Type": "application/json" },
    body: JSON.stringify(dados),
    signal,
  });
  return lerResposta<{ ativa: boolean }>(resposta);
}

async function desligarNotificacoes(token: string, registro: ServiceWorkerRegistration) {
  const inscricao = await registro.pushManager.getSubscription();
  if (!inscricao) return;
  try {
    await chamar(token, "DELETE", { endpoint: inscricao.endpoint }, AbortSignal.timeout(5000));
  } finally {
    await inscricao.unsubscribe();
  }
}

type Preferencia =
  | { estado: "carregando" }
  | { estado: "indisponivel"; descricao: string }
  | { estado: "pronto"; registro: ServiceWorkerRegistration | null; chave: string; ativa: boolean };

export function PreferenciaNotificacoes({ token }: { token: string }) {
  const [preferencia, setPreferencia] = useState<Preferencia>({ estado: "carregando" });
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const controle = new AbortController();
    function atualizar(valor: Preferencia) {
      if (!controle.signal.aborted) setPreferencia(valor);
    }
    async function carregar() {
      if (iOS() && !estaNoApp()) {
        return atualizar({ estado: "indisponivel", descricao: `No iPhone ou iPad, adicione o ${TEMA.nomeApp} à Tela de Início e abra pelo ícone para ativar os avisos.` });
      }
      if (!window.isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        return atualizar({ estado: "indisponivel", descricao: `Abra o ${TEMA.nomeApp} em HTTPS em um navegador compatível para ativar os avisos.` });
      }
      const resposta = await fetch(rota, { headers: { "x-token": token }, signal: controle.signal });
      const { chave } = await lerResposta<{ chave: string | null }>(resposta);
      if (!chave) return atualizar({ estado: "indisponivel", descricao: "Os avisos ainda não estão configurados para este evento." });
      const registro = await navigator.serviceWorker.getRegistration(worker) ?? null;
      const inscricao = registro?.active ? await registro.pushManager.getSubscription() : null;
      const ativa = inscricao ? (await chamar(token, "POST", { acao: "verificar", endpoint: inscricao.endpoint })).ativa : false;
      atualizar({ estado: "pronto", registro, chave, ativa });
    }
    void carregar().catch((falha) => {
      if (falha.name !== "AbortError") atualizar({ estado: "indisponivel", descricao: "Os avisos estão indisponíveis. Atualize a página para tentar novamente." });
    });
    return () => controle.abort();
  }, [token]);

  async function alternar() {
    if (preferencia.estado !== "pronto" || ocupado) return;
    setOcupado(true);
    setErro("");
    try {
      let registro = preferencia.registro;
      if (preferencia.ativa && registro) {
        await desligarNotificacoes(token, registro);
      } else {
        // Solicita a permissão no clique, antes de aguardar o início do service worker.
        if (typeof Notification !== "undefined" && Notification.permission === "default") {
          const permissao = await Notification.requestPermission();
          if (permissao === "default") {
            setErro("Autorize as notificações para receber os avisos da festa.");
            return;
          }
          if (permissao !== "granted") throw new Error("Permissão negada.");
        }
        if (!registro?.active) {
          await navigator.serviceWorker.register(worker);
          registro = await navigator.serviceWorker.ready;
        }
        const base64 = preferencia.chave.replaceAll("-", "+").replaceAll("_", "/");
        const chave = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
        const inscricao = await registro.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: chave,
        });
        await chamar(token, "POST", inscricao.toJSON());
      }
      setPreferencia({ ...preferencia, registro, ativa: !preferencia.ativa });
    } catch {
      setErro(typeof Notification !== "undefined" && Notification.permission === "denied"
        ? "O navegador bloqueou as notificações. Libere a permissão nas configurações do site."
        : "Não deu para atualizar os avisos. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="space-y-2 border-t border-border pt-3" aria-label="Notificações do navegador">
      <p className="text-sm font-semibold">Notificações do navegador</p>
      {preferencia.estado === "carregando" && (
        <p role="status" className="text-sm text-muted-foreground">Verificando se os avisos estão disponíveis…</p>
      )}
      {preferencia.estado === "pronto" && (
        <>
          <p className="text-sm text-muted-foreground">Receba um aviso sempre que o pódio da festa mudar.</p>
          <Button type="button" size="touch" variant="outline" onClick={alternar} disabled={ocupado}>
            {preferencia.ativa ? <BellOff aria-hidden="true" /> : <Bell aria-hidden="true" />}
            {preferencia.ativa ? "Desativar notificações" : "Ativar notificações"}
          </Button>
        </>
      )}
      {preferencia.estado === "indisponivel" && <p className="text-sm text-muted-foreground">{preferencia.descricao}</p>}
      {erro && <p role="alert" className="text-sm text-error">{erro}</p>}
    </section>
  );
}
