# Brindaí

App para festas: do primeiro brinde ao último. Cada pessoa brinda com uma selfie, marca quem brindou junto e ajuda a festa a bater a meta. Drink e água valem igual, e quem bebe rápido demais precisa de uma água para voltar a pontuar. Os participantes entram pelo link compartilhado no grupo e informam nome e time uma única vez (salvo no navegador e por cookie). A interface prioriza iOS Safari e Android Chrome e inclui modo telão para desktop e TV 16:9.

Nasceu em uma confraternização de fim de ano e foi publicado como modelo, sem nenhum dado do evento original.

## Temas

Escolha o tema com `NEXT_PUBLIC_TEMA` (lido no build). O tema muda o nome do app, os textos, a paleta de cores e os ícones; o banco e as regras são os mesmos.

| `NEXT_PUBLIC_TEMA` | Nome | Para quê | Item principal | Visual |
| --- | --- | --- | --- | --- |
| `festa` (padrão) | Brindaí | Qualquer comemoração | Drink | Escuro: preto, amarelo e rosa |
| `chopp` | CHOPP BI | Festa com chopp | Chopp | Claro |
| `drinks` | DRINK BI | Bar com bebidas alcoólicas em geral | Dose | Claro |

Os textos ficam em [`src/lib/tema.ts`](src/lib/tema.ts) e as cores em [`src/app/globals.css`](src/app/globals.css) (`:root[data-tema="..."]`). Para criar um tema novo, adicione uma entrada em `TEMAS`, uma paleta com o mesmo `id`, os desenhos em [`src/components/IconesChopp.tsx`](src/components/IconesChopp.tsx) e o logo em `public/temas/<id>/logo.svg`. Inclua o tema em `scripts/gerar-icones.mjs` e rode `node scripts/gerar-icones.mjs` para criar os ícones do app.

### Personalizar o evento

| Variável | Para quê |
| --- | --- |
| `NEXT_PUBLIC_FESTA_INICIO` / `NEXT_PUBLIC_FESTA_FIM` | Horário da festa em ISO 8601 (ex.: `2027-12-11T11:30:00-03:00`). |
| `NEXT_PUBLIC_NOME_EVENTO` | Nome usado nos textos de encerramento (ex.: `Confra 2027`). |
| `NEXT_PUBLIC_FEED_ATIVO` | `0` desliga o feed depois da festa. |
| `NEXT_PUBLIC_VIDEO_ENCERRAMENTO_URL` / `..._CAPA` | Vídeo de encerramento (e imagem de capa) exibido em `/video`. |
| `NEXT_PUBLIC_VIDEO_MENSAGEM` | Agradecimento abaixo do vídeo; separe parágrafos com `\|`. |

Os times do cadastro ficam em [`src/lib/equipes.ts`](src/lib/equipes.ts).

## Rodar localmente

Use Node.js 22.13 ou superior na linha 22, ou Node.js 24 ou superior, com npm. Rode os comandos na raiz do projeto.

```bash
npm ci
npm run dev -- --hostname 127.0.0.1
```

Abra o [cadastro](http://127.0.0.1:3000), o [painel](http://127.0.0.1:3000/dashboard) ou a [administração](http://127.0.0.1:3000/admin). Em desenvolvimento, a senha do admin é `cerveja` quando `ADMIN_KEY` está ausente.

Com as variáveis de armazenamento em branco, o banco fica em `.data/db.json` e as selfies em `.data/fotos/`. Um checkout novo começa sem registros. Para avaliar as telas com pessoas fictícias, rode `node scripts/popular-local.mjs` (substitui os dados locais; use `CHOPP_DATA_DIR` para gravar em outra pasta). O Git ignora `.data/` e `.env.local`. Use o [modelo de ambiente](.env.example) quando precisar configurar algum serviço. Credenciais de produção conectam a instância local aos dados reais do evento.

Para acessar pelo celular na mesma rede Wi-Fi, inicie o servidor com `npm run dev -- --hostname 0.0.0.0` e abra `http://<IP-do-computador>:3000` no aparelho. O seletor do navegador decide se oferece câmera, galeria ou ambas.

## Páginas

| Rota | O que faz |
| --- | --- |
| `/` | Cadastro rápido por nome e equipe (escolhida numa lista fechada, definida em `src/lib/equipes.ts`) e aceite do aviso sobre as fotos. O acesso fica salvo no navegador usado para entrar. Depois de entrar, abre `/inicio`. Suporta `?destino=/copo` para abrir a captura após entrar. |
| `/inicio` | Tela inicial: a foto mais recente em destaque, a fileira “Do primeiro brinde ao último”, um aviso por vez (convite para confirmar um brinde, missão no ar, volta pra casa ou prêmios), sua posição e quanto falta para a meta. Quando a meta é batida, uma tela cheia chama todo mundo para a foto. |
| `/dashboard` | Ranking de brindes, meta, gráfico de brindes ao longo da festa, times e perguntas temáticas. No desktop, o painel tem **Modo telão**. |
| `/feed` | Fotos, águas, drinks e recados ao vivo, com reações ilustradas, comentários e quem brindou junto. Cada pessoa pode excluir os próprios recados, comentários e publicações. No drink, exclui só a foto: o brinde continua contando. |
| `/copo` | **Brindar:** escolha drink ou água, tire a selfie (ou use a galeria), marque quem brindou junto e escreva uma legenda opcional. O medidor mostra os drinks da última hora e avisa quando a água vai ser pedida. `?tipo=agua` abre com a água escolhida e `?galera=1` abre a foto da meta. O intervalo entre drinks é de 45 segundos, e reenviar a mesma foto após erro de conexão reutiliza o registro. |
| `/linha-do-tempo` | Álbum da festa (aba “Timeline” no celular): fotos por participante ou por time, com o tipo do registro e o horário. “Iniciar apresentação” passa todas em ordem de horário. Na apresentação, use as setas para navegar, espaço para pausar ou continuar e Esc para sair. |
| `/perfil` | Brindes, águas, posição e medalhas da pessoa, edição de nome, equipe e foto, correção do tipo de uma foto publicada, compartilhamento do link e resumo em imagem. Ao mudar de equipe, os brindes passam a contar para a nova equipe. No celular, abre pelo avatar no canto superior direito. |
| `/premios` | Os quatro prêmios da festa e o álbum. Durante a festa mostra a parcial. |
| `/tv` | Atalho para a TV do local: abre o painel direto no **Modo telão**, com painel e fotos em rotação. Use **Tela cheia** no cabeçalho do telão. |
| `/admin` | Organizador com cadastro autorizado entra por **Meu perfil → Administração**. O acesso por senha também funciona quando configurado. A sessão dura oito horas. Permite lançar missões, definir a meta de brindes e o horário da festa, criar times, ocultar fotos, moderar o feed e encerrar a festa. Use **Zerar registros** para preparar a festa mantendo os perfis. Em **Perfis cadastrados**, exclua as contas de teste. |

O horário padrão da festa é **11/12/2027, das 11h30 às 18h, no horário de Brasília**; ajuste com `NEXT_PUBLIC_FESTA_INICIO` e `NEXT_PUBLIC_FESTA_FIM`. O organizador também pode mudar o horário no admin.

Os endereços antigos `/entrar` e `/qr` redirecionam para `/`.

### Regras do brinde

- **Drink e água valem 1 brinde cada.** Só foto e recado não pontuam. Não há contagem de litros nem de estoque: o número da festa só cresce.
- **3 drinks em 1 hora pedem água.** O app avisa antes; depois do 3º, o próximo drink pode ser registrado, mas só volta a pontuar depois de uma água, que zera a contagem.
- **Águas pontuam a cada 15 minutos**, para o ranking não virar disputa de cliques. A água que encerra uma pausa sempre pontua.
- **Voltar pra casa** (abre a Uber com a partida no local da pessoa) só aparece na última hora, depois da festa e no segundo aviso de água seguido.

Os limites ficam em [`src/lib/config.ts`](src/lib/config.ts) e o cálculo em [`src/lib/pontos.ts`](src/lib/pontos.ts). Os pontos não são gravados: apagar ou corrigir um registro recalcula o placar.

### Dinâmicas da festa

- **Missão relâmpago:** a organização escolhe uma missão pronta ou escreve uma e define a duração. Quem marcar que cumpriu, em um drink ou uma água, ganha 2 brindes em vez de 1, uma vez por missão. A confirmação é na confiança.
- **Meta da festa:** ao chegar ao número definido no admin (100 por padrão, 0 desliga), o app chama todo mundo para a foto da galera. Ela vale 1 brinde para quem tirou e para cada pessoa marcada que confirmar.
- **Brinde em grupo:** marque quem brindou junto. Cada pessoa confirma no próprio celular e ganha 1 brinde, sem contar como drink dela. Quem está na pausa da água confirma depois de beber água.
- **Prêmios:** foto mais curtida, melhor legenda (a legenda da foto com mais reações, fora a campeã), craque da água e time mais animado (mais brindes em grupo). Nenhum premia quantidade de álcool.
- **Narração no feed:** primeiro brinde, meta batida, foto da galera e viradas de liderança. Nada é gravado no banco: apagar um registro recalcula a narração.
- **Medalhas:** Early Adopter, Hidratação em dia, Influencer da Festa, Time Completo e Saideira. Aparecem no ranking e em **Meu perfil**.
- **Resumo da festa:** em **Meu perfil**, **Gerar meu resumo** cria uma imagem (1080 × 1350) com brindes, posição, drinks, águas e medalhas.

## Depois da festa: feed desativado e vídeo

Quando a festa acabar, você pode tirar o feed do ar e publicar um vídeo de encerramento, sem apagar nada do banco:

1. Suba o vídeo (MP4 vertical, H.264, de preferência até 20 MB) em `public/video/` ou em qualquer URL pública.
2. Defina `NEXT_PUBLIC_FEED_ATIVO=0`, `NEXT_PUBLIC_VIDEO_ENCERRAMENTO_URL` (e opcionalmente `NEXT_PUBLIC_VIDEO_ENCERRAMENTO_CAPA` e `NEXT_PUBLIC_VIDEO_MENSAGEM`) e publique de novo, porque essas variáveis entram no build.
3. A aba **Feed** vira **Vídeo**, `/feed` redireciona para `/video`, `GET /api/feed` responde 410 e a tela inicial ganha um atalho para o vídeo. Sem vídeo, a aba vira **Retrospectiva**.

## Verificar mudanças

```bash
npm run lint
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Para revisar o fluxo, faça um cadastro de teste, registre uma foto com legenda e confirme a atualização do painel, sua presença no feed e suas selfies em `/perfil` e `/linha-do-tempo`. Confira os tamanhos de celular e desktop, o gráfico por teclado e a apresentação. Use um banco isolado para testar exclusões na administração.

A suíte Playwright usa armazenamento temporário e cobre convite, acesso salvo, reenvio, a regra da água, brinde em grupo, missão, meta, prêmios, telão e moderação. Para rodar partes ao mesmo tempo, use uma porta por parte: `E2E_PORT=3201 npx playwright test --shard=1/3`. Confira a câmera física em um aparelho real. Veja os [critérios de revisão visual](design.md#critérios-para-revisar-a-implementação).

## Publicar na Vercel

1. Faça um fork ou use este repositório como template e importe-o na Vercel com o framework Next.js (`npx vercel link` e `npx vercel deploy`). Defina `NEXT_PUBLIC_TEMA` se não quiser o tema padrão.
2. Conecte um Postgres no Neon e disponibilize `DATABASE_URL` ou `POSTGRES_URL`. As tabelas são criadas no primeiro acesso.
3. Conecte um Vercel Blob privado para as selfies. O app aceita `BLOB_READ_WRITE_TOKEN` ou a configuração de OIDC do projeto com `BLOB_STORE_ID`. [Vercel Blob privado](https://vercel.com/docs/vercel-blob/private-storage) · [Autenticação do SDK](https://vercel.com/docs/vercel-blob/using-blob-sdk#authentication)
4. Os perfis da organização são autorizados por ID: configure `ADMIN_PARTICIPANT_IDS` com os IDs separados por vírgulas (o ID aparece em **Meu perfil** e no `/admin`). Para ter também um acesso independente por senha, configure `ADMIN_KEY`. Após mudar as variáveis em **Production**, faça um novo deploy. [Variáveis de ambiente da Vercel](https://vercel.com/docs/environment-variables)
5. Deixe `EVENT_INVITE_KEY` sem valor para liberar o acesso direto pelo endereço do site. Compartilhe `https://seu-dominio/` no grupo. No computador do telão, abra `/dashboard` e selecione **Modo telão**.
6. Abra `/api/saude` e confira `banco`, `bancoConfigurado`, `bancoOk`, `fotos`, `fotosConfiguradas` e `adminAtivo`. Teste entrada pelo link normal e envio de selfie no endereço publicado. Em um banco já usado, confira a meta e o horário no admin, pois os ajustes salvos prevalecem sobre o padrão.

### Desempenho e cotas no dia da festa

- **Fotos:** a chave de cada foto é única, então `/api/fotos/...` responde com cache de um ano. Sem `EVENT_INVITE_KEY`, a CDN da Vercel também guarda a foto e cada imagem sai do Blob uma única vez por tamanho. Cada instância mantém as fotos recentes e as miniaturas em memória, e a foto recém-enviada já entra nesse cache. Isso protege a cota do Blob no plano Hobby (10 mil leituras e 2 mil uploads por mês, com teto de 20 leituras por segundo; ao estourar, o Blob para até o ciclo virar). Confira o uso em **Vercel → Usage → Blob** antes da festa.
- **Selfie oculta ou excluída:** some do feed, do painel e da linha do tempo na hora. A foto excluída também sai da CDN (tag `foto:<chave>`) e passa a responder 404.
- **Uploads:** o celular já envia JPEG de até 900 px (cerca de 100–150 KB). O servidor só refaz a imagem quando chega algo fora do padrão (PNG/HEIC, foto grande ou com metadados), limitado a 1080 px.
- **Atualizações automáticas:** o painel atualiza a cada 5 s, o feed a cada 8 s e o início a cada 10 s, e as abas em segundo plano param de atualizar. `/api/dashboard` e `/api/missao` ficam alguns segundos na CDN, e cada instância reaproveita a leitura completa do banco por 5 s (quem grava algo vê a mudança na hora; os outros celulares, em até 5 s).
- **Banco (Neon):** o plano gratuito permite 5 GB de transferência por mês e suspende o banco ao estourar. Cada leitura do feed traz todos os registros da festa, por isso o reaproveitamento de 5 s. Confira **Neon → Usage → Network transfer** antes da festa.
- **Telão:** pede ao navegador para manter a tela acesa (Screen Wake Lock). Mesmo assim, desative a proteção de tela e a suspensão do computador.

### Diagnóstico

| Sinal em `/api/saude` | O que conferir |
| --- | --- |
| `bancoConfigurado: false` | Conexão do Neon e variáveis do ambiente publicado. |
| `bancoOk: false` | Detalhe em `erroBanco` e acesso ao Postgres. |
| `fotosConfiguradas: false` | Conexão e configuração do Vercel Blob. |
| `adminAtivo: false` | Perfis autorizados e senha administrativa no ambiente publicado. |

### Notificações do navegador

Gere um par com `npx web-push generate-vapid-keys` e configure `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` no ambiente publicado. Mantenha o mesmo par durante a festa, pois trocar as chaves exige que os participantes assinem novamente. Se quiser informar o contato da organização ao provedor de push, defina `VAPID_SUBJECT` com um endereço `mailto:` ou uma URL HTTPS.

Depois do cadastro, o painel mobile mostra **App e avisos → Configurar**. A pessoa pode dispensar a sugestão e usar as mesmas opções em **Meu perfil**. No Android, o botão **Instalar** (com o nome do tema) abre o convite do Chrome quando disponível. O menu do navegador oferece a instalação manual. No iPhone e iPad, use **Compartilhar → Adicionar à Tela de Início** no Safari e abra o app pelo ícone antes de ativar as notificações.

Em aparelhos com iOS ou iPadOS anteriores ao 17.2, quem quiser usar o ícone deve adicionar o site à Tela de Início e fazer o primeiro cadastro por lá. A cópia do cookie ao adicionar o app passou a ser suportada [no iOS e iPadOS 17.2](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/).

Selecione **Ativar notificações** e aceite a permissão do navegador. Os avisos chegam para recados, comentários, selfies e trocas de liderança geral. A inscrição é por navegador ou aparelho. Em dispositivos na rede da festa, acesse o endereço publicado em HTTPS. Após o deploy, confira `notificacoesConfiguradas` em `/api/saude` e valide a entrega em aparelhos reais.

### Depois da festa

Em **Administração → Encerramento da festa**, use **Ver prévia** para conferir a apresentação com os dados e as fotos visíveis naquele momento. Use **Encerrar festa** para fechar cadastros, brindes e interações do feed. A ação libera **Ver retrospectiva** no painel e envia o link aos aparelhos inscritos para receber avisos. Use **Abrir retrospectiva** para exibir no telão e **Enviar aviso da retrospectiva** para tentar novamente se necessário. A retrospectiva reúne as selfies visíveis, da primeira à última, e fecha com o pódio e os créditos.

O cadastro informa que o nome e as selfies aparecem no telão e na linha do tempo e que os dados serão apagados alguns dias depois. A organização faz a remoção em `/admin`, pela opção **Apagar todos os dados**, confirmada com `APAGAR TUDO`. A ação remove participantes, registros, fotos de perfil e selfies do armazenamento ativo. As imagens são servidas pela própria aplicação em `/api/fotos/...`.

## Estrutura do projeto

| Caminho | Responsabilidade |
| --- | --- |
| [`src/app/`](src/app) | Páginas e API com o App Router do Next.js. |
| [`src/app/globals.css`](src/app/globals.css) | Temas, tokens de cor e integração com Tailwind CSS 4. |
| [`src/components/ui/`](src/components/ui) | Componentes shadcn/ui com Base UI. A configuração fica em [`components.json`](components.json). |
| [`src/lib/cliente.ts`](src/lib/cliente.ts) | Cadastro salvo no navegador, compressão de fotos e formatação. |
| [`src/lib/db.ts`](src/lib/db.ts) e [`src/lib/fotos.ts`](src/lib/fotos.ts) | Banco e selfies em disco local ou em Neon e Vercel Blob. |
| [`src/lib/pontos.ts`](src/lib/pontos.ts) e [`src/lib/brindar.ts`](src/lib/brindar.ts) | Regras do brinde, ritmo dos drinks, convites e missão. |
| [`src/lib/stats.ts`](src/lib/stats.ts) e [`src/lib/config.ts`](src/lib/config.ts) | Cálculos do painel, agrupamentos, limites e valores padrão. |
| [`design.md`](design.md) | Especificação mobile-first, componentes, estados e critérios de revisão. |

Beba com moderação. Se for dirigir, chame um carro.

## Licença

[MIT](LICENSE).
