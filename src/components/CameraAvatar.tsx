"use client";

import { Camera, ImageUp, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { comprimirFoto } from "@/lib/cliente";

// Câmera frontal em tela cheia com um círculo-guia: o que fica dentro do círculo
// vira a foto de perfil (recorte quadrado, exibido redondo no app).

const LADO_SAIDA = 480;

export type FotoAvatar = { blob: Blob; previa: string };

type Estado = "abrindo" | "ao-vivo" | "revisando" | "sem-camera";

export function CameraAvatar({ aoConfirmar, aoFechar }: { aoConfirmar: (foto: FotoAvatar) => void; aoFechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const circulo = useRef<HTMLDivElement>(null);
  const fluxo = useRef<MediaStream | null>(null);
  const entradaArquivo = useRef<HTMLInputElement>(null);
  const entradaGaleria = useRef<HTMLInputElement>(null);
  const botaoGaleria = useRef<HTMLButtonElement>(null);
  const botaoPrincipal = useRef<HTMLButtonElement>(null);
  const pedidoCamera = useRef(0);
  const fotoEntregue = useRef<string | null>(null);
  const montada = useRef(false);
  const [estado, setEstado] = useState<Estado>("abrindo");
  const [foto, setFoto] = useState<FotoAvatar | null>(null);
  const [erro, setErro] = useState("");

  const pararCamera = useCallback(() => {
    pedidoCamera.current += 1;
    fluxo.current?.getTracks().forEach((faixa) => faixa.stop());
    fluxo.current = null;
  }, []);

  const abrirCamera = useCallback(async () => {
    const pedido = ++pedidoCamera.current;
    setErro("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setEstado("sem-camera");
      return;
    }
    setEstado("abrindo");
    try {
      const novo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
      if (pedido !== pedidoCamera.current) {
        novo.getTracks().forEach((faixa) => faixa.stop());
        return;
      }
      fluxo.current = novo;
      if (video.current) {
        video.current.srcObject = novo;
        await video.current.play().catch(() => {});
      }
      if (pedido === pedidoCamera.current) setEstado("ao-vivo");
    } catch {
      if (pedido !== pedidoCamera.current) return;
      setErro("Não deu para abrir a câmera. Tente a galeria ou a câmera do celular.");
      setEstado("sem-camera");
    }
  }, []);

  useEffect(() => {
    montada.current = true;
    const inicio = setTimeout(() => void abrirCamera(), 0);
    return () => {
      montada.current = false;
      clearTimeout(inicio);
      pararCamera();
    };
  }, [abrirCamera, pararCamera]);

  useEffect(() => () => {
    if (foto && foto.previa !== fotoEntregue.current) URL.revokeObjectURL(foto.previa);
  }, [foto]);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") aoFechar();
    }
    window.addEventListener("keydown", aoTeclar);
    const corpo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      document.body.style.overflow = corpo;
    };
  }, [aoFechar]);

  useEffect(() => {
    if (estado === "abrindo") botaoGaleria.current?.focus();
    else botaoPrincipal.current?.focus();
  }, [estado]);

  async function capturar() {
    const v = video.current;
    const c = circulo.current;
    if (!v || !c || !v.videoWidth) return;
    const pedido = pedidoCamera.current;
    // O vídeo usa object-cover: converte o círculo da tela para pixels do vídeo.
    const caixa = v.getBoundingClientRect();
    const guia = c.getBoundingClientRect();
    const escala = Math.max(caixa.width / v.videoWidth, caixa.height / v.videoHeight);
    const desvioX = (caixa.width - v.videoWidth * escala) / 2;
    const desvioY = (caixa.height - v.videoHeight * escala) / 2;
    const lado = guia.width / escala;
    // A prévia é espelhada (como um espelho); na fonte, o x fica invertido.
    const centroTelaX = guia.left + guia.width / 2 - caixa.left;
    const centroX = (caixa.width - centroTelaX - desvioX) / escala;
    const centroY = (guia.top + guia.height / 2 - caixa.top - desvioY) / escala;

    const canvas = document.createElement("canvas");
    canvas.width = LADO_SAIDA;
    canvas.height = LADO_SAIDA;
    const ctx = canvas.getContext("2d")!;
    // Salva espelhado, igual ao que a pessoa viu na tela.
    ctx.translate(LADO_SAIDA, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, centroX - lado / 2, centroY - lado / 2, lado, lado, 0, 0, LADO_SAIDA, LADO_SAIDA);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    canvas.width = 0;
    canvas.height = 0;
    if (!montada.current || pedido !== pedidoCamera.current) return;
    if (!blob) {
      setErro("Não foi possível capturar a foto. Tente de novo.");
      return;
    }
    pararCamera();
    setFoto({ blob, previa: URL.createObjectURL(blob) });
    setEstado("revisando");
  }

  async function escolherArquivo(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    setErro("");
    try {
      // Recorta o quadrado central da foto escolhida.
      const { blob: reduzida } = await comprimirFoto(arquivo, 1200, 0.9);
      const bitmap = await createImageBitmap(reduzida);
      const lado = Math.min(bitmap.width, bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = LADO_SAIDA;
      canvas.height = LADO_SAIDA;
      canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - lado) / 2, (bitmap.height - lado) / 2, lado, lado, 0, 0, LADO_SAIDA, LADO_SAIDA);
      bitmap.close();
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
      canvas.width = 0;
      canvas.height = 0;
      if (!montada.current) return;
      if (!blob) throw new Error();
      pararCamera();
      setFoto({ blob, previa: URL.createObjectURL(blob) });
      setEstado("revisando");
    } catch {
      if (montada.current) setErro("Não foi possível abrir essa foto. Tente outra.");
    }
  }

  function tirarOutra() {
    setFoto(null);
    void abrirCamera();
  }

  function confirmar() {
    if (!foto) return;
    // A URL da prévia passa a ser de quem recebeu a foto.
    const entregue = foto;
    fotoEntregue.current = entregue.previa;
    setFoto(null);
    aoConfirmar(entregue);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-avatar-titulo"
      className="fixed inset-0 z-50 flex flex-col bg-[#10161f] text-[#fffbf2]"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div>
          <h2 id="camera-avatar-titulo" className="text-lg font-semibold">Foto do perfil</h2>
          <p className="text-sm text-[#fffbf2]/75">
            {estado === "revisando" ? "Assim vai ficar o seu ícone." : "Encaixe o rosto dentro do círculo."}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon-lg" onClick={aoFechar} aria-label="Fechar câmera" className="text-[#fffbf2] hover:bg-white/10 hover:text-[#fffbf2]">
          <X className="size-6" aria-hidden="true" />
        </Button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        <video
          ref={video}
          playsInline
          muted
          aria-hidden="true"
          className={`absolute inset-0 size-full -scale-x-100 object-cover ${estado === "ao-vivo" || estado === "abrindo" ? "" : "invisible"}`}
        />

        {estado === "revisando" && foto && (
          <div className="absolute inset-0 grid place-items-center">
            {/* Prévia local (blob:), o next/image não se aplica. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={foto.previa}
              alt="Prévia da foto do perfil"
              className="aspect-square w-[min(76vw,56vh)] rounded-full object-cover ring-4 ring-[#f2a516]"
            />
          </div>
        )}

        {(estado === "ao-vivo" || estado === "abrindo") && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            {/* Escurece tudo fora do círculo; a borda tracejada mostra o recorte. */}
            <div
              ref={circulo}
              className="aspect-square w-[min(76vw,56vh)] rounded-full border-[3px] border-dashed border-[#f2a516] shadow-[0_0_0_200vmax_rgba(16,22,31,0.68)]"
            />
            {estado === "abrindo" && (
              <span role="status" className="absolute inline-flex items-center gap-2 text-sm">
                <Spinner aria-hidden="true" /> Abrindo câmera…
              </span>
            )}
          </div>
        )}

        {estado === "sem-camera" && (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            <div className="space-y-3">
              <div className="mx-auto grid aspect-square w-40 place-items-center rounded-full border-[3px] border-dashed border-[#f2a516]/70">
                <Camera className="size-10 text-[#f2a516]" aria-hidden="true" />
              </div>
              <p className="text-sm text-[#fffbf2]/85">{erro || "Este navegador não abre a câmera aqui."}</p>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {erro && estado !== "sem-camera" && <p role="alert" className="text-center text-sm text-[#ffb4a8]">{erro}</p>}
        <input ref={entradaArquivo} type="file" accept="image/*" capture="user" tabIndex={-1} className="sr-only" onChange={escolherArquivo} />
        <input ref={entradaGaleria} type="file" accept="image/*" aria-label="Imagem da galeria" tabIndex={-1} className="sr-only" onChange={escolherArquivo} />
        {estado === "revisando" ? (
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" size="action" variant="outline" onClick={tirarOutra} className="border-white/30 bg-transparent text-[#fffbf2] hover:bg-white/10 hover:text-[#fffbf2]">
              <RotateCcw className="size-5" aria-hidden="true" /> Tirar outra
            </Button>
            <Button ref={botaoPrincipal} type="button" size="action" onClick={confirmar}>Usar foto</Button>
          </div>
        ) : estado === "sem-camera" ? (
          <Button ref={botaoPrincipal} type="button" size="action" className="w-full" onClick={() => entradaArquivo.current?.click()}>
            <ImageUp className="size-5" aria-hidden="true" /> Usar a câmera do celular
          </Button>
        ) : (
          <div className="flex items-center justify-center">
            <button
              ref={botaoPrincipal}
              type="button"
              onClick={() => void capturar()}
              disabled={estado !== "ao-vivo"}
              aria-label="Tirar foto"
              className="grid size-20 place-items-center rounded-full border-4 border-[#fffbf2] transition-transform outline-none focus-visible:ring-4 focus-visible:ring-[#f2a516] active:scale-95 disabled:opacity-50"
            >
              <span className="size-[60px] rounded-full bg-[#f2a516]" />
            </button>
          </div>
        )}
        {estado !== "revisando" && (
          <Button ref={botaoGaleria} type="button" size="action" variant="outline" onClick={() => entradaGaleria.current?.click()}
            className="w-full border-white/30 bg-transparent text-[#fffbf2] hover:bg-white/10 hover:text-[#fffbf2]">
            <ImageUp aria-hidden="true" /> Escolher da galeria
          </Button>
        )}
      </div>
    </div>
  );
}
