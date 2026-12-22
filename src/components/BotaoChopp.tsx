"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

export type EstadoBotaoChopp = "idle" | "pouring" | "done" | "draining";

const BOLHAS = [
  { left: "8%", size: 4, dur: "2.4s", delay: "0.0s", op: 0.8, drift: "4px" },
  { left: "16%", size: 6, dur: "3.1s", delay: "0.9s", op: 0.6, drift: "-5px" },
  { left: "25%", size: 3, dur: "2.1s", delay: "0.4s", op: 0.85, drift: "3px" },
  { left: "34%", size: 5, dur: "2.9s", delay: "1.5s", op: 0.7, drift: "-4px" },
  { left: "45%", size: 4, dur: "2.6s", delay: "0.2s", op: 0.75, drift: "5px" },
  { left: "54%", size: 7, dur: "3.4s", delay: "1.1s", op: 0.5, drift: "-6px" },
  { left: "63%", size: 3, dur: "2.0s", delay: "1.8s", op: 0.9, drift: "3px" },
  { left: "72%", size: 5, dur: "2.7s", delay: "0.6s", op: 0.72, drift: "-3px" },
  { left: "81%", size: 4, dur: "2.3s", delay: "1.3s", op: 0.8, drift: "4px" },
  { left: "90%", size: 6, dur: "3.0s", delay: "0.3s", op: 0.62, drift: "-4px" },
] as const;

const FIZZ = [
  { left: "11%", size: "2px", fd: "620ms", delay: "0ms", fx: "6px" },
  { left: "19%", size: "3px", fd: "710ms", delay: "40ms", fx: "-5px" },
  { left: "28%", size: "2px", fd: "590ms", delay: "20ms", fx: "4px" },
  { left: "39%", size: "3px", fd: "740ms", delay: "60ms", fx: "-6px" },
  { left: "49%", size: "2px", fd: "640ms", delay: "10ms", fx: "5px" },
  { left: "58%", size: "3px", fd: "700ms", delay: "50ms", fx: "-4px" },
  { left: "67%", size: "2px", fd: "610ms", delay: "30ms", fx: "6px" },
  { left: "76%", size: "3px", fd: "730ms", delay: "20ms", fx: "-5px" },
  { left: "85%", size: "2px", fd: "600ms", delay: "45ms", fx: "4px" },
  { left: "92%", size: "2px", fd: "660ms", delay: "15ms", fx: "-3px" },
] as const;

function CamadaLiquida({
  rotulo,
  icone,
  badge,
  badgeBumped,
}: {
  rotulo: string;
  icone?: ReactNode;
  badge?: string | number;
  badgeBumped?: boolean;
}) {
  return (
    <>
      <span className="btn-chopp__beer" aria-hidden="true">
        <span className="btn-chopp__foam-wrap">
          <svg
            className="btn-chopp__foam-wave btn-chopp__foam-wave--back"
            viewBox="0 0 600 24"
            preserveAspectRatio="none"
          >
            <path
              d="M0 14 Q25 4 50 14 T100 14 T150 14 T200 14 T250 14 T300 14 Q325 4 350 14 T400 14 T450 14 T500 14 T550 14 T600 14 V24 H0 Z"
              fill="var(--beer-foam-2)"
            />
          </svg>
          <svg
            className="btn-chopp__foam-wave btn-chopp__foam-wave--front"
            viewBox="0 0 600 24"
            preserveAspectRatio="none"
          >
            <path
              d="M0 12 Q30 2 60 12 T120 12 T180 12 T240 12 T300 12 Q330 2 360 12 T420 12 T480 12 T540 12 T600 12 V24 H0 Z"
              fill="var(--beer-foam-1)"
            />
          </svg>
        </span>

        <span className="btn-chopp__body">
          <span className="btn-chopp__bubbles">
            {BOLHAS.map((b, i) => (
              <span
                key={i}
                className="btn-chopp__bubble"
                style={
                  {
                    left: b.left,
                    width: `${b.size}px`,
                    height: `${b.size}px`,
                    "--dur": b.dur,
                    "--delay": b.delay,
                    "--op": b.op,
                    "--drift": b.drift,
                  } as CSSProperties
                }
              />
            ))}
          </span>
          <span className="btn-chopp__fizz-burst">
            {FIZZ.map((f, i) => (
              <span
                key={i}
                className="btn-chopp__fizz-dot"
                style={
                  {
                    left: f.left,
                    "--s": f.size,
                    "--fd": f.fd,
                    "--fdelay": f.delay,
                    "--fx": f.fx,
                  } as CSSProperties
                }
              />
            ))}
          </span>
        </span>
      </span>

      <span className="btn-chopp__condensation" aria-hidden="true" />

      <span className="btn-chopp__content">
        {icone && <span className="btn-chopp__icon" aria-hidden="true">{icone}</span>}
        <span className="btn-chopp__label">{rotulo}</span>
      </span>

      {badge !== undefined && (
        <span
          className={cn("btn-chopp__badge", badgeBumped && "is-bumped")}
          aria-hidden="true"
        >
          {badge}
        </span>
      )}
    </>
  );
}

export function BotaoChopp({
  ref,
  estado = "idle",
  rotulo,
  icone,
  badge,
  badgeBumped = false,
  pronto = false,
  disabled = false,
  onClick,
  "aria-describedby": ariaDescribedBy,
  className,
}: {
  ref?: Ref<HTMLButtonElement>;
  estado?: EstadoBotaoChopp;
  rotulo: string;
  icone?: ReactNode;
  badge?: string | number;
  badgeBumped?: boolean;
  pronto?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  "aria-describedby"?: string;
  className?: string;
}) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn("btn-chopp", className)}
      data-state={estado}
      data-ready={pronto ? "true" : undefined}
      disabled={disabled}
      aria-describedby={ariaDescribedBy}
      onClick={onClick}
    >
      <CamadaLiquida
        rotulo={rotulo}
        icone={icone}
        badge={badge}
        badgeBumped={badgeBumped}
      />
    </button>
  );
}

export function LinkBotaoChopp({
  href,
  rotulo,
  icone,
  compacto = false,
  className,
}: {
  href: string;
  rotulo: string;
  icone?: ReactNode;
  compacto?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("btn-chopp", compacto && "btn-chopp--compact", className)}
      data-state="idle"
      data-ready="true"
    >
      <CamadaLiquida rotulo={rotulo} icone={icone} />
    </Link>
  );
}
