# CHOPP BI

Especificação de design mobile-first para a confraternização (*Business Intelligence aplicado à confraternização*). A jornada principal começa pelo link enviado no grupo, passa pelo cadastro persistente no navegador (`localStorage` + cookie) e permite registrar um copo com selfie em um toque. O painel mostra os números ao vivo e em telão 16:9, o `/feed` reúne fotos, emoticons e recados, a aba `Timeline` (linha do tempo) mostra as selfies por participante e por time e `/perfil` concentra placar e selfies pessoais.

## Direção visual

- Use o tema claro **Lager de praia**: fundo branco quente, cartões brancos com contorno areia, texto em tinta azul-marinho e o dourado do chope como cor de destaque. O tema é sempre claro, mesmo com o aparelho em modo escuro (`color-scheme: light` e variante `dark:` restrita à classe `.dark`). Use o laranja (`--primary`) em texto de destaque, links e botões padrão, e o dourado (`cerveja`) em fundos e contornos realçados. No cadastro, o destaque é o botão de entrada. No registro, é a ação de captura ou a prévia da selfie com o botão animado de chopp (`BotaoChopp`). No painel, os totais e o gráfico acumulado conduzem a leitura.
- Use o logo da marca `LogoChoppBi` (caneca de chope com gráfico de barras; fonte em [`public/logo-chopp-bi.svg`](public/logo-chopp-bi.svg), componente em [`IconesChopp.tsx`](src/components/IconesChopp.tsx)) no cabeçalho, nos ícones do aplicativo ([`src/app/icon.png`](src/app/icon.png), [`src/app/apple-icon.png`](src/app/apple-icon.png) e [`src/app/favicon.ico`](src/app/favicon.ico)) e na imagem Open Graph de compartilhamento ([`src/app/opengraph-image.tsx`](src/app/opengraph-image.tsx)). Depois de mudar o SVG, rode `node scripts/gerar-icones.mjs` para regenerar os PNGs e o favicon.
- Use Bricolage Grotesque (`font-display`) nos títulos `h1`–`h3` e nos números grandes dos indicadores, e Geist no restante, com `tabular-nums` para contagens, litros, horários e valores dos rankings. Geist Mono fica reservada a URLs ou códigos quando a distinção entre caracteres ajudar.
- Use os ícones vetoriais do conjunto `CHOPP BI` ([`IconesChopp.tsx`](src/components/IconesChopp.tsx) e [`IconesReacoes.tsx`](src/components/IconesReacoes.tsx)): grade de 32 × 32, traço azul-marinho de 2 px com pontas arredondadas, preenchimento dourado de chope, espuma creme e laranja como acento, sem brilho, sombra ou volume. Use-os nos KPIs, no card de insights, no estado vazio de captura, nas reações do feed e nos insights (no pódio e no ranking do painel não há medalhas nem coroa), combinados com ícones Lucide para controles e navegação. Mantenha rótulos visíveis nas ações principais e dê um nome acessível aos botões que usam apenas ícone.
- As selfies são o conteúdo visual da plataforma. Use proporção de 3:4 nas miniaturas, com dimensões reservadas antes do carregamento, e preserve as fotos reais nos avatares do ranking e dos últimos registros (com iniciais apenas quando a foto estiver ausente). Na prévia e na visualização ampliada, mostre a imagem inteira.
- Escreva em português do Brasil, com frases curtas e tom bem-humorado leve no painel (como o card *“Perguntas temáticas”*, que brinca com o fluxo de perguntas da empresa). Use “Registrar copo”, “Tirar selfie” e “Copo registrado”. Formate números e horários em `pt-BR`, por exemplo `12,5 L` e `21:40`.

## Tokens

Declare as variáveis semânticas do shadcn/ui em [`src/app/globals.css`](src/app/globals.css) e exponha-as ao Tailwind 4 com `@theme inline`. Os valores abaixo definem o tema padrão. [Temas do shadcn/ui](https://ui.shadcn.com/docs/theming)

| Token | Valor | Uso |
| --- | --- | --- |
| `--background` | `#FFFBF2` | Fundo da aplicação (branco quente) |
| `--foreground`, `--card-foreground`, `--popover-foreground`, `--secondary-foreground`, `--tinta` | `#1E2A3A` | Texto principal, botão de chope e controle segmentado ativo |
| `--card`, `--popover` | `#FFFFFF` | Painéis, diálogos e sugestões |
| `--secondary`, `--muted`, `--accent`, `--areia` | `#FFF3D9` | Ação secundária, fundos neutros e itens realçados |
| `--muted-foreground` | `#6E5B3E` | Metadados, ajuda e eixos (6,3:1 sobre o fundo) |
| `--primary`, `--ring` | `#B9520B` | Texto de destaque, botão padrão e foco visível (4,8:1) |
| `--primary-foreground` | `#FFFFFF` | Texto sobre o laranja |
| `cerveja` (`--beer-bright`) | `#F2A516` | Fundos e contornos realçados, aba ativa e líquido |
| `--border` | `#EEDFC0` | Separadores e contornos de painéis |
| `--input` | `#9A8560` | Contorno dos campos e controles sem preenchimento |
| `--chart-1` | `#E8960F` | Série principal do gráfico |
| `--destructive`, `--destructive-foreground` | `#B91C1C`, `#FFFFFF` | Botão de exclusão |
| `--success`, `--error` | `#15803D`, `#B91C1C` | Texto e ícones de confirmação e erro |

| Elemento | Tamanho / altura de linha | Peso |
| --- | --- | --- |
| Título de tela | 28 / 34 px | 650 |
| Título de seção | 18 / 24 px | 600 |
| Corpo, campo e botão principal | 16 / 24 px | 400 no texto e 600 na ação |
| Rótulo e texto auxiliar | 14 / 20 px | 400–500 |
| Valor principal | 36 / 40 px | 600 |

Use espaçamentos de 4, 8, 12, 16, 24 e 32 px. Nos formulários, use 16 px entre campos e 24 px entre grupos. Use raios de 8 px em miniaturas, 12 px em controles e 16 px em cartões ou diálogos. Reserve sombra discreta para superfícies sobrepostas.

## Movimento e resposta ao toque

| Interação | Comportamento |
| --- | --- |
| Toque no botão principal | Feedback imediato pela cor de fundo e escala visual de `0.98` por 100 ms. Preserve a posição do rótulo e a área de toque. |
| Lista de equipes | Abra em 150 ms com `ease-out`, abaixo do campo e com a mesma largura dele. A seleção por teclado funciona durante a abertura. |
| Foto ampliada | Use a transição do `Dialog` centralizado, com entrada de 180 ms em `ease-out` e saída de 120 ms. O gesto da faixa de fotos acompanha o dedo e os botões permitem avançar ou voltar. |
| Confirmação do registro | Mostre “Copo registrado” no aviso de status e no `BotaoChopp` (`pouring` → `done` com espuma, bolhas e brilho no vidro → retorno suave `draining` → `idle`) apenas após a confirmação real da API. Em erro ou `429`, volte imediatamente para `idle` preservando a foto. |
| Botão `BotaoChopp` | Em repouso, o copo é de vidro azul-marinho (`--tinta`) com texto creme. Em estado cheio (`pouring` / `done` / `:active`), troque o texto para `--tinta` sobre o líquido dourado para manter contraste mínimo AA, mantendo a badge numérica em fundo azul-marinho translúcido. Ondas e bolhas animam somente durante interação ou envio. |
| Atualização do painel | Atualize valores, rankings e gráfico diretamente. Mantenha o espaço das métricas estável e use números tabulares para facilitar a leitura. |

Para deslocamento e escala, use `transform`. Para aparecimento e saída, use `opacity`. Declare as propriedades animadas explicitamente. Respeite `prefers-reduced-motion: reduce` com mudanças imediatas, feedback de toque pela cor e apresentação inicialmente pausada. O foco visível deve aparecer de imediato. Valide que fechar, reabrir ou avançar durante uma transição responde ao último comando. [Transitions.dev](https://github.com/Jakubantalik/transitions.dev) · [Guia de desempenho de animações de Emil Kowalski](https://github.com/emilkowalski/skills/blob/main/performance-cheatsheet.md)

## Estrutura responsiva e navegação

| Largura | Composição |
| --- | --- |
| 320–639 px | Uma coluna com margens de 16 px. A ordem é copos e litros, barril de estoque, pódio com selfies, gráfico acumulado e consumo por time. Os outros indicadores (três colunas centralizadas, com divisórias) e as perguntas temáticas vêm depois. O perfil fica na barra inferior. |
| 640–1023 px | A ordem mobile é mantida, com margens de 24 px no painel. |
| A partir de 1024 px | Os 6 indicadores formam a faixa superior, com duas colunas para o estoque. `Consumo por time` e `Perguntas temáticas` dividem a linha abaixo do gráfico, ao lado do `Ranking individual`. Os cartões se alinham pelo topo e crescem conforme seu conteúdo. O botão “Modo telão” e o CTA `LinkBotaoChopp` (“Registrar copo”, quando cadastrado) ficam no cabeçalho. No telão, o painel ocupa a largura disponível. O gráfico e as linhas do ranking individual crescem com a altura da janela, e o ranking mostra mais participantes em telas altas. O consumo por time mostra quatro posições inicialmente, com opção de expandir. A apresentação alterna entre painel (30 s), foto mais votada em Foto de capa! (10 s, quando há votos) e fotos do feed ao vivo (24 s, com 6 s por foto). Os controles permitem pausar e escolher qualquer tela. A galeria mostra autoria, legenda e reações recebidas. |

- No celular, mantenha a navegação principal em uma barra fixa no rodapé (`BarraInferior`), com 5 abas (`Início`, `Painel`, botão central elevado **Registrar** → `/copo` ou `/?destino=/copo`, `Feed` e `Timeline` (linha do tempo)). Use `aria-current="page"` com pílula Material 3 sobre o ícone ativo e `env(safe-area-inset-bottom)` + `scroll-padding-bottom` para não cobrir elementos em foco. O perfil fica no avatar (`LinkPerfil`) no canto superior direito das telas. O cabeçalho mostra só o logo e o avatar: sem selo “Ao vivo”, data ou horário (um aviso “Sem conexão” aparece apenas quando a atualização falha). No desktop (`lg+`), exiba `NavegacaoEvento` no cabeçalho. No cadastro, peça nome, equipe e aceite do aviso sobre as fotos.
- Na barra fixa inferior mobile, destaque o botão central **Registrar copo**: círculo dourado liso (`--beer-bright`, #F2A516), sem degradê nem brilho interno, só com o anel claro e a sombra. A tela de captura usa a mesma barra fixa das demais telas mobile, com **Registrar** ativo. No corpo da página, destaque **Tirar selfie** e **Anexar imagem**. Na prévia, permita trocar a foto ou confirmar o registro. O feed mostra fotos e recados na mesma sequência.
- Mantenha alvos de toque de pelo menos 44 × 44 px e o botão principal com pelo menos 48 px de altura. Permita zoom, quebra de nomes longos e navegação por teclado. A rolagem horizontal fica restrita à faixa de fotos, que também tem controles de avanço e retorno.

## Telas e componentes

Use componentes do catálogo oficial do shadcn/ui. A composição da página, os textos e o fluxo de câmera pertencem ao produto. [Repositório shadcn/ui](https://github.com/shadcn-ui/ui) · [Catálogo de componentes](https://ui.shadcn.com/docs/components)

| Rota | Ordem e comportamento no celular | Componentes shadcn/ui |
| --- | --- | --- |
| `/` | Título, nome, equipe escolhida numa lista fechada (`SeletorEquipe`, sem digitação, para não haver grafias diferentes da mesma equipe), foto de perfil opcional, aceite do aviso sobre as fotos e botão “Registrar”. O acesso fica salvo no navegador e abre `?destino=` (padrão `/inicio`). | `Field`, `Input`, `Select`, `Checkbox`, `Button`, `Alert` |
| `/inicio` | Um único copo pilsner grande (`CopoGrande`: boca larga, laterais arredondadas afinando até um pé de vidro grosso, contorno num traço só, sem marcas de volume, chope com colarinho de espuma). Por padrão mostra o **Chopp restante**; o botão discreto “Inverter” no canto do card troca para o **Estoque esperado**. Nas duas visões, uma linha preta contínua marca o nível do chope (o topo do líquido, abaixo do colarinho) e uma linha pontilhada cinza marca a outra medida; os rótulos ficam fora do copo, nas laterais (o da linha preta à esquerda, o da pontilhada à direita), para não cobrir o chope. O título acima do card diz qual estoque o copo mostra; abaixo ficam os litros e o valor da linha pontilhada. Embaixo, `RelogioContagem`: uma volta inteira = do início ao fim da contagem; o ponteiro azul-marinho marca o tempo (consumo esperado) e o anel dourado o consumo real. O relógio fica no centro, com o tempo restante à esquerda e as porcentagens à direita. A janela vem de `inicioContagem` e `fimContagem` nos ajustes. | `Card`, `Button`, `Alert`, `Skeleton`, `BarraInferior` |
| `/dashboard` | Totais de copos e litros, estoque, gráfico acumulado (chope com bolhas de gás subindo em duas camadas; paradas com movimento reduzido), consumo por time (barras douradas lisas), ranking e perguntas temáticas com as quatro respostas visíveis. Cada linha mostra a pergunta, o ícone, a resposta e o dado correspondente. O KPI Participantes mostra só o total de pessoas. Ícones dos big numbers: três canecas (as duas de trás ficam atrás da principal, que tem contorno de recorte), torneira com jato contínuo de chope, sem gota (litros consumidos), e três barris deitados empilhados em vista 3/4 (estoque). Nos big numbers, o número é grande (`clamp(1.6rem, 8.5vw, 2.75rem)`, sem quebra de linha) e o ícone fica ao lado dele, centralizado na mesma linha. No mobile, o card de estoque mostra o título, os litros restantes e, ao lado do número, uma fileira de barris (`BarrisEstoque`, um barril a cada 10 L: cheios em madeira, o parcial preenchido de baixo para cima, os vazios só em contorno claro), que ocupa a largura do card. Sem degradê nem barra de progresso. Abaixo, só quando existe um horário calculado, aparece “Fim previsto”; não há mensagens de status como “Sem registros recentes”. O pódio é um pódio clássico (2º, 1º, 3º): selfie, nome e “copos · litros” sobre degraus lisos de alturas diferentes, com o número da posição. Sem medalhas, coroa, cards coloridos ou degradê; a selfie do 1º é só um pouco maior. O ranking usa o número da posição em todas as linhas, sem destaque colorido no top 3; só a linha da própria pessoa fica realçada. O pódio permite expandir o ranking. O desktop inclui o modo telão. | `Card`, `Progress`, `Chart`, `Avatar`, `Skeleton`, `Empty`, `Alert`, `BotaoChopp`, `BarraInferior` |
| `/feed` | Feed ao vivo com campo de recado no topo, pílula “Novos registros” quando rolado, selfies com legenda opcional, ampliação em `Dialog`, sete reações ilustradas (“Saúde!” com o brinde, “Trincando” com a caneca e o floco, “Embalado” com a chama, “Lenda” com a coroa, “Kkkk” com o rosto rindo, “Mais uma!” com o sino e “Amei” com o coração), “Foto de capa!” nas publicações com foto e comentários nos copos. No celular, mostre as reações que receberam votos e agrupe as opções em **Reagir**. | `Card`, `Avatar`, `Aspect Ratio`, `Dialog`, `Input`, `Button`, `Skeleton`, `Empty`, `Alert`, `BarraInferior` |
| `/copo` | Identidade e total pessoal, ações de câmera e galeria no centro, prévia com volume estimado e confirmação com total e classificação. No celular, a prévia usa uma miniatura ampliável e a legenda opcional abre em um diálogo, mantendo o botão de registro visível na tela principal. | `Button`, `BotaoChopp`, `Input`, `Dialog`, `Alert`, `Spinner`, `BarraInferior` |
| `/linha-do-tempo` | Tela “Linha do tempo” (rótulo “Timeline” na barra inferior). Abas **Pessoas** (por participante, âncora `#participante-{id}`, fotos por copo) e **Times** (fotos de todos os membros em ordem de horário, legenda com primeiro nome). As setas do carrossel e o botão Apresentar (só ícone no celular) ficam no cabeçalho do card, sem linha própria; legenda da miniatura em duas linhas. “Iniciar apresentação” (na linha do título, à direita; só o ícone de play no celular) passa todas as selfies da festa em ordem de horário, uma por vez; pessoas e times mostram no desktop as últimas fotos lado a lado. Troca de foto com fade cruzado de 700 ms (`.foto-entra`/`.foto-sai`), sem animação com movimento reduzido. Anterior, próximo, pausar e sair. | `Tabs`, `Carousel`, `Aspect Ratio`, `Dialog`, `Button`, `Skeleton`, `Empty`, `Alert`, `BarraInferior` |
| `/perfil` | Resumo pessoal (avatar, nome, área, copos, litros, posição geral e da área), edição de perfil, botão de compartilhar/copiar o link da festa, opções do app e avisos e carrossel “Suas selfies” com ampliação. | `Card`, `Avatar`, `Carousel`, `Aspect Ratio`, `Dialog`, `Button`, `Alert`, `BarraInferior` |
| `/admin` | Senha, ajustes de volume, estoque e janela da contagem (início e fim, no horário de Brasília), lista dos copos recentes e área de exclusão. Mostre a unidade nos campos. Ao excluir um copo, identifique o registro. Ao apagar todos os dados, explicite o alcance da exclusão e mantenha “Cancelar” disponível. | `Field`, `Input`, `Button`, `Card`, `Alert`, `Alert Dialog` |

No gráfico, combine `ChartContainer` e `ChartTooltipContent` com o Recharts existente. Use altura mínima de 220 px no celular, unidade e horários legíveis, leitura por toque e teclado e um resumo textual com o total mais recente. Mantenha os números principais fora do tooltip. No telão, exiba ambos os rankings lado a lado quando couberem. [Chart do shadcn/ui](https://ui.shadcn.com/docs/components/chart)

## Registro e estados

1. **Captura.** “Tirar selfie” aciona o seletor nativo com preferência pela câmera frontal. “Escolher foto” abre o seletor de imagens. Se a pessoa cancelar, volte ao estado anterior sem mensagem de erro.
2. **Prévia.** Mostre a foto e as três opções de volume estimado. **Normal** vem selecionado e usa o volume configurado no admin. **Meio cheio** usa 50% e **Super cheio**, 125%. Durante a preparação, mostre “Preparando foto…”. Durante o envio, use “Registrando…” e bloqueie um segundo toque.
3. **Confirmação.** Após o retorno da API, mostre “Copo registrado” e o total. Use a espera de 45 segundos definida em [`src/lib/config.ts`](src/lib/config.ts). Se a API devolver `429`, mantenha a prévia e mostre o tempo informado antes de permitir uma nova tentativa.
4. **Recuperação.** Em falhas de rede ou upload, preserve a foto e reutilize o identificador do envio na nova tentativa. Se o registro tiver sido confirmado, mostre o resultado existente. Em erro de arquivo, permita escolher outra imagem. Se o cadastro local tiver expirado ou for inválido, encaminhe ao cadastro com uma mensagem clara.

O painel mantém os últimos dados carregados quando uma atualização a cada 5 segundos falha. Mostre “Reconectando” e a hora da última atualização. Na falha inicial, ofereça “Tentar novamente”. Use `Skeleton` apenas durante o primeiro carregamento e `Empty` quando a consulta retornar sem registros. Aplique o mesmo tratamento de carregamento, erro e vazio à linha do tempo.

Mostre erros junto da ação ou do campo correspondente, preservando os valores já preenchidos. Associe ajuda e erros aos campos e anuncie confirmações em uma região de status. Informe mudanças de conectividade sem anunciar cada atualização do painel ou segundo de espera. Use foco visível e indique os estados com texto além da cor. Ao abrir um diálogo, mova o foco para dentro dele. Ao fechar, retorne o foco ao botão que o abriu ou ao próximo controle equivalente. Adote contraste mínimo de 4,5:1 para texto comum e 3:1 para texto grande e elementos visuais necessários para reconhecer controles. [Contraste de texto, WCAG](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [Contraste de controles, WCAG](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

## Aplicação no projeto

- O App Router usa o preset `base-nova` do shadcn/ui com Base UI. A configuração fica em [`components.json`](components.json) e os componentes em [`src/components/ui`](src/components/ui), disponíveis pelo alias `@/components/ui`. Use as variantes de botão para ação primária, secundária e destrutiva. [shadcn/ui no Next.js](https://ui.shadcn.com/docs/installation/next)
- A navegação desktop fica em [`NavegacaoEvento.tsx`](src/components/NavegacaoEvento.tsx) e a barra fixa mobile do rodapé em [`BarraInferior.tsx`](src/components/BarraInferior.tsx).
- O botão animado de registro fica em [`BotaoChopp.tsx`](src/components/BotaoChopp.tsx) (com estilos e suporte a movimento reduzido e `forced-colors` em [`globals.css`](src/app/globals.css)), os ícones vetoriais em [`IconesChopp.tsx`](src/components/IconesChopp.tsx) e as reações do feed em [`IconesReacoes.tsx`](src/components/IconesReacoes.tsx) e [`reacoes.ts`](src/lib/reacoes.ts).
- A persistência dupla (`localStorage` + cookie `chopp_bi_token`) e a compressão com liberação de memória de canvas para iOS Safari ficam em [`cliente.ts`](src/lib/cliente.ts). O painel, o feed e a linha do tempo recebem dados calculados por [`stats.ts`](src/lib/stats.ts).

## Referências de design

- **Ledger Design System, da pasta `developer-monetizati-design-system`.** Os exemplos de tipografia, KPIs, gráfico e lista de atividade no `design-system.html` servem de referência para números tabulares e alinhamento das listas. O verde financeiro, a navegação lateral e os efeitos de luz do material ficam fora da direção visual deste produto.
- **Unslop, de Damir Sokolovsky.** A revisão prioriza um foco por tela. No registro, a selfie e o botão principal ganham destaque. No painel, o gráfico e os totais conduzem a leitura. [Unslop](https://github.com/heydamir/unslop)
- **Transitions.dev.** Os exemplos de abertura de menu, diálogo e confirmação ajudam a escolher a origem e a duração das transições. Aplique esses princípios ao `Combobox`, ao `Dialog` e ao aviso de registro. [Catálogo de transições](https://github.com/Jakubantalik/transitions.dev)
- **Taste Skill.** Aproveite a revisão no navegador com os rótulos em português, textos ampliados e diferentes recortes de imagem. Use fotos de teste com enquadramentos variados para revisar as miniaturas. A direção visual continua baseada na festa e nas selfies da plataforma. [Taste Skill](https://github.com/Leonxlnx/taste-skill)
- **React Bits.** O `Carousel` serve de referência para o gesto na faixa de selfies. Implemente a interação com o `Carousel` do shadcn/ui previsto para a linha do tempo. Os totais do painel são leituras ao vivo e aparecem com seu valor final assim que chegam. [Carousel do React Bits](https://reactbits.dev/components/carousel) · [Count Up](https://reactbits.dev/text-animations/count-up)
- **Skills de Emil Kowalski.** Use `mobile-native` como referência para teclado, altura visível e áreas seguras e `interrupt-ui` para testar interações rápidas. Use `break-ui` e `fix-layout-shift` ao testar nomes longos, contagens grandes, conexão lenta e fotos que carregam depois do texto. [Repositório de Emil Kowalski](https://github.com/emilkowalski/skills)

## Critérios para revisar a implementação

- Confira 320, 390 e 768 px com nomes longos e zoom de 200%. Valide a navegação por teclado, foco visível, contraste e alvos de toque.
- Em Safari no iPhone e Chrome no Android, faça o percurso link compartilhado → cadastro → painel → captura → prévia → confirmação → feed → perfil. Teste cancelamento, troca de foto, perda de conexão, persistência via cookie e teclado aberto.
- Confira painel vazio, painel com atualização interrompida, foto ausente, linha do tempo com fotos e apresentação com movimento reduzido. Confirme que controles fixos não cobrem conteúdo.
- Abra e feche uma foto rapidamente, percorra várias selfies em sequência e teste o painel com rede lenta e contagens longas. Confira se o foco acompanha a interação e se os controles ficam na mesma posição quando chegam imagens ou dados.
- Revise a composição em 1920 × 1080. No admin, verifique confirmação e cancelamento de exclusões com dados de teste.
