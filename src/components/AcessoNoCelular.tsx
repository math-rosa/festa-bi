"use client";

import { TEMA } from "@/lib/tema";
import { Download, Smartphone, X } from "lucide-react";
import { useId, useState } from "react";
import { PreferenciaNotificacoes } from "@/components/PreferenciaNotificacoes";
import { Button } from "@/components/ui/button";
import { pedirInstalacao, useInstalacao } from "@/lib/instalacao-app";

const chaveAviso = "chopp-bi:acesso-no-celular-dispensado";

export function InstalarChopp() {
  const tipo = useInstalacao();
  const [erro, setErro] = useState(false);
  if (!tipo || tipo === "instalado") return null;

  return (
    <section className="space-y-2" aria-label={`Instalação do ${TEMA.nomeApp}`}>
      <p className="text-sm font-semibold">Adicionar à tela inicial</p>
      {tipo === "ios" ? (
        <p className="text-sm text-muted-foreground">
          No Safari, toque em <strong>Compartilhar</strong> e em <strong>Adicionar à Tela de Início</strong>.
          Ative <strong>Abrir como App</strong> se a opção aparecer. Depois, abra o {TEMA.nomeApp} pelo ícone para ativar os avisos.
        </p>
      ) : tipo === "nativo" ? (
        <Button type="button" size="touch" variant="outline"
          onClick={() => { setErro(false); void pedirInstalacao().catch(() => setErro(true)); }}>
          <Download aria-hidden="true" /> Instalar {TEMA.nomeApp}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">
          Abra o link no Chrome e, no menu <strong>⋮</strong>, toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.
        </p>
      )}
      {erro && <p role="alert" className="text-sm text-error">Use a opção de instalação no menu do navegador.</p>}
    </section>
  );
}

export function AcessoNoCelular({ token }: { token: string }) {
  const tipo = useInstalacao();
  const [aberto, setAberto] = useState(false);
  const [dispensado, setDispensado] = useState(() => {
    try { return localStorage.getItem(chaveAviso) === "sim"; } catch { return false; }
  });
  const painel = useId();

  if (!tipo || dispensado) return null;

  function dispensar() {
    setDispensado(true);
    try { localStorage.setItem(chaveAviso, "sim"); } catch {}
  }

  return (
    <aside aria-label="Acesso rápido no celular" className="rounded-xl border border-border bg-card px-3 lg:hidden">
      <div className="flex flex-wrap items-center gap-x-2">
        <Smartphone className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="min-w-0 flex-1 py-2 text-sm font-semibold">
          {tipo === "instalado" ? "Avisos da festa" : "App e avisos"}
        </p>
        <Button type="button" variant="ghost" size="touch" aria-expanded={aberto} aria-controls={painel}
          className="px-2 text-primary" onClick={() => setAberto((atual) => !atual)}>
          {aberto ? "Fechar" : "Configurar"}
        </Button>
        <Button type="button" variant="ghost" size="touch" aria-label="Agora não"
          className="size-11 shrink-0 px-0 text-muted-foreground" onClick={dispensar}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <div id={painel} hidden={!aberto} className="space-y-3 pb-3">
        {aberto && (
          <>
            <InstalarChopp />
            {tipo !== "ios" && <PreferenciaNotificacoes token={token} />}
          </>
        )}
      </div>
    </aside>
  );
}
