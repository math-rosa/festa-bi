# Brindaí

Especificação mobile-first do app de festas. A jornada começa pelo link enviado no grupo, passa por um cadastro curto que fica salvo no navegador e leva ao primeiro brinde com selfie. O tom é de festa entre amigos: a foto vem primeiro, os números depois.

## Princípios

- **Uma coisa por vez.** Cada tela tem uma ação principal em amarelo. No Início aparece um aviso por vez: convite, missão, volta pra casa ou prêmios.
- **Água e drink valem igual.** Nenhuma tela mostra litros, estoque ou barril, e nenhum prêmio olha para a quantidade de álcool.
- **Avisar antes.** O medidor mostra o ritmo na escolha e na confirmação, para a pausa da água nunca ser surpresa.
- **Carona na hora certa.** “Voltar pra casa” só aparece na última hora, depois da festa e no segundo aviso de água seguido.
- **Só pontua quem confirma.** Ninguém ganha brinde por marcação de outra pessoa sem confirmar no próprio celular.
- **Uma tela, sem rolar.** Início, cadastro, Brindar e prêmios cabem inteiros no celular, mesmo com as barras do navegador abertas. A foto ocupa a altura que sobra e, até 700 px de altura, a variante `baixa:` aperta os espaços. Só rolam as telas de lista: painel, feed, timeline, perfil e organização.

## Direção visual (tema `festa`)

- Fundo preto, amarelo como cor de ação e rosa como faísca. O texto sobre amarelo é sempre preto. O azul da água (`--agua`) aparece só na água.
- A marca escrita ([`Marca.tsx`](src/components/Marca.tsx)) vai no Início, no cadastro, no painel e nos prêmios. O “b” no quadrado amarelo é o ícone do app. As faíscas (`Faiscas`) marcam comemoração: brinde feito, meta e água.
- Grandstander (`font-display`) nos títulos e números grandes, Geist no restante, com `tabular-nums` em contagens e horários. Os temas `chopp` e `drinks` usam Bricolage Grotesque.
- Fotos impressas (`.foto-impressa`: borda clara e leve rotação) contam a história da festa. A etiqueta amarela (`.etiqueta`) segura legendas e títulos curtos.
- Português do Brasil, frases curtas. Use “Brindar”, “Brinde feito!” e “Agora vai uma água!”. Números e horários em `pt-BR`.

## Tokens

As variáveis ficam em [`src/app/globals.css`](src/app/globals.css), por tema, e chegam ao Tailwind 4 com `@theme inline`. Valores do tema padrão:

| Token | Valor | Uso |
| --- | --- | --- |
| `--background` | `#101010` | Fundo |
| `--foreground` | `#FFF9ED` | Texto principal e borda das fotos |
| `--card` | `#1F1D1A` | Cartões e diálogos |
| `--secondary`, `--areia` | `#2B2823` | Ação secundária e realces neutros |
| `--muted-foreground` | `#C9C2B4` | Texto auxiliar |
| `--primary`, `cerveja` | `#FFDA00` | Ação principal, seleção e destaques |
| `--primary-foreground`, `--tinta` | `#101010` | Texto sobre amarelo |
| `--destaque` | `#FF087A` | Faíscas e raio da missão |
| `--border`, `--input` | `#35322C`, `#8A8478` | Separadores e contorno de campos |
| `--destructive`, `--error` | `#FF8F86` | Exclusão e erro |
| `--success` | `#7FDC9B` | Confirmação |

Raios de 16 px em cartões e 28 px nas opções de bebida. Botões em pílula, com 60 px de altura na ação principal. Alvos de toque de pelo menos 44 × 44 px.

## Navegação

- No celular, barra fixa no rodapé com `Início`, `Painel`, **Brindar** (botão central elevado), `Feed` e `Timeline`. O perfil fica no avatar, no canto superior direito. O Brindar ocupa a tela toda, sem a barra, com fechar no topo.
- No desktop, a navegação e o botão Brindar ficam no cabeçalho.
- O Next guarda a tela ao sair dela. Cada visita ao Brindar precisa começar do zero; só o rascunho da foto continua salvo.

## Telas

| Rota | Ordem e comportamento no celular |
| --- | --- |
| `/` | Marca, nome, time (lista fechada), combinados da festa, Entrar e foto de perfil opcional. |
| `/inicio` | Última foto com a legenda na etiqueta, um aviso por vez, sua posição e quanto falta para a meta. No desktop, também a fileira “Do primeiro brinde ao último”, que no celular fica só na Timeline. Sem fotos, “Bora brindar?”. Na meta batida, tela cheia uma vez por aparelho. |
| `/copo` | Escolha de drink ou água, medidor de ritmo e selfie. Depois, quem brindou junto, missão (se houver), legenda e Brindar. Na pausa, tela “Agora vai uma água!” com os horários dos últimos drinks. Confirmação com foto, total, posição e ritmo. |
| `/dashboard` | Ranking de brindes, meta, gráfico, times e perguntas. O desktop inclui o modo telão, que alterna painel, foto de capa e fotos do feed. |
| `/feed` | Recado no topo, fotos e registros, com quem brindou junto, reações e comentários. |
| `/linha-do-tempo` | Fotos por pessoa ou time e apresentação em ordem de horário. |
| `/premios` | Os quatro prêmios. No desktop, também o botão do álbum, que no celular é a aba Timeline. Durante a festa, avisa que é parcial. |
| `/perfil` | Brindes, águas, posição, medalhas, resumo em imagem e minhas fotos. |
| `/admin` | Encerramento, missão, times, meta e horário, drinks registrados, perfis e moderação. |

## Estados

- **Captura:** cancelar o seletor volta ao estado anterior, sem erro. A foto escolhida vira rascunho no aparelho até publicar ou descartar.
- **Envio:** “Enviando…” bloqueia um segundo toque. Em falha de rede, a foto fica e o mesmo identificador é reutilizado, sem duplicar o brinde.
- **Espera:** 45 segundos entre drinks, com contagem no botão.
- **Sem pontuar:** o texto diz o motivo (pausa da água ou águas próximas) e o que fazer.
- **Carregamento e erro:** `Skeleton` só no primeiro carregamento. Se uma atualização falhar, mantenha os dados e avise. Na falha inicial, ofereça “Tentar novamente”.
- **Acessibilidade:** a troca de etapa leva o foco para o título. Estados nunca dependem só da cor. Contraste mínimo de 4,5:1 no texto e 3:1 nos controles. Respeite `prefers-reduced-motion`.

## Critérios para revisar a implementação

- Confira 320 × 568, 375 × 553, 390 × 664, 390 × 844 e desktop, com nomes longos e zoom de 200%. Início, cadastro, Brindar e prêmios não rolam em nenhum desses tamanhos.
- Em Safari no iPhone e Chrome no Android, faça o percurso link → cadastro → brinde → feed → perfil, com a câmera real, e abra “Voltar pra casa”.
- Confira festa vazia, convite, missão, pausa da água, meta batida, última hora e festa encerrada.
- Revise o telão em 1366 × 768 e 1920 × 1080.
- Confira os temas `chopp` e `drinks`, que usam as mesmas telas.
