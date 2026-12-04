# OpenDeck

[🇺🇸 English](README.md) · [🇧🇷 Português (BR)](README.pt-BR.md)

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Instalar%20OpenDeck-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/opendeck/ckjdjjoihjmdcfnhmdbafklegbamlkfd)
[![GitHub Release](https://img.shields.io/github/v/release/soupetersen/OpenDeck?style=for-the-badge&color=1e293b)](https://github.com/soupetersen/OpenDeck/releases/latest)
[![Licença: MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-10b981?style=for-the-badge)](LICENSE)

**OpenDeck** é um fork completamente modernizado do [OldTweetDeck](https://github.com/dimdenGD/OldTweetDeck) que substitui o bundle legado minificado de 2022 por uma interface web moderna em **React 19 + TypeScript + Vite + Tailwind CSS v4**, rodando 100% localmente dentro da extensão em `https://x.com/i/tweetdeck`.

![OpenDeck Showcase](store-assets/promo-marquee-1400x560.png)

## Principais Melhorias em Relação ao OldTweetDeck

- **UI 100% Moderna & Fluida**:
  - **Arrastar e soltar colunas** (`@dnd-kit`) pelo cabeçalho para reordenar livremente.
  - **Redimensionamento individual de largura** arrastando a borda direita de cada coluna (ou usando presets `S / M / L / XL`).
  - **Timelines fluidas sem sobreposição** com `React.memo` e conversas conectadas visualmente na timeline (linha vertical contínua, contexto `<Nome> respondeu` e quebra clicável **Ver conversa completa**).
  - **3 Temas integrados**: Escuro (Dim), AMOLED (Preto puro) e Claro, com densidade e tamanho de fonte configuráveis.
  - **Respostas dentro da própria coluna (estilo TweetDeck clássico)**: clicar em um post abre a conversa e replies na mesma coluna com botão `← Voltar` preservando a posição exata da rolagem.
  - **Micro-interações estilo X**: halos circulares no hover, explosão de partículas e anel no Like, bounce no Repost, pop no Bookmark e entrada suave de novos posts ao vivo.
  - **Modo Ao Vivo (Auto) adaptativo**: lê os cabeçalhos `x-rate-limit-*` do X em tempo real para atualizar o mais rápido possível sem cair em HTTP 429 (padrão em **Seguindo**, opcional em qualquer coluna junto com intervalos fixos a partir de `5s`).
  - **Proteção contra conflitos de CSS e RTL**: isola os estilos da interface e força `dir="ltr"`, resolvendo os bugs #581, #582 e #554.
- **Recursos Modernos do X (2025–2026)**:
  - **Artigos do X (X Articles)**: renderiza cards de artigos com modal leitor completo dentro do OpenDeck.
  - **Enquetes interativas (Polls)**: vote direto em qualquer coluna ou resposta de thread com barras de porcentagem em tempo real e sincronização imediata com o X.
  - **Comunidades do X**: nova coluna de Comunidades (cole URL ou ID) + badge clicável nos posts.
  - **Contagens de Visualizações (Views) e Salvos (Bookmarks)** + selo de **post editado** + botão **"Ver citações"** (`quoted_tweet_id:`).
  - **Note Tweets recolhíveis**: posts longos são recolhidos automaticamente com botão *"Mostrar mais / Mostrar menos"* (#497).
  - **Tradução automática no viewport**: traduz posts em idiomas estrangeiros automaticamente com cache em memória (#542).
- **Mais Tipos de Colunas & Power User**:
  - **Seguindo (Following)**, **Para Você (For You)**, **Tópicos algorítmicos**, **Comunidades**, **Notificações**, **Menções**, **Busca** (Latest / Top / Media / People), **Listas** (com gerenciador de membros inline #548/#533), **Perfis**, **Itens Salvos (Bookmarks)** e **Explorar / Trends**.
  - **Silenciamento global real**: palavras e `@usuários` silenciados (ou bloqueados) filtram posts principais, RTs, respostas **e citações** (#131, #197, #387, #427).
  - **Alertas por coluna**: sons sintetizados via Web Audio (`Chime`, `Pop`, `Ping`) + notificações desktop compatíveis com Windows 11 (#221, #381, #338).
  - **Domínio configurável ao copiar links**: `x.com`, `fixupx.com`, `fxtwitter.com` ou `vxtwitter.com` (#212).
  - **Player de vídeo moderno (HTML5 + HLS.js)**: resolve a quebra de reprodução de vídeos (#563) e inclui Lightbox de imagens com zoom.
  - **Composer completo**: threads encadeadas, **Ctrl+V** para colar imagens da área de transferência, barra de progresso de upload (#534), ALT text, reply, quote, emojis e rascunhos locais.
  - **Atalhos de teclado**: `N` (novo post), `A` (adicionar coluna), `R` (atualizar tudo), `,` (configurações), `?` (atalhos), `Esc` (fechar).
- **Zero Dependências Externas, Proteção contra Rate Limit & Auto-Cura**:
  - Remove downloads remotos do GitHub (~7 MB por abertura), remove `oldtd.org` e remove `tweetdeck.dimden.dev`.
  - **Solver 100% em TypeScript puro (`src/api/challenge.ts`)**: gera `x-client-transaction-id` localmente via Web Crypto SHA-256 — **zero `eval()`, zero `sandbox`, zero código remoto** (compatível com Chrome Web Store e Firefox AMO).
  - **Autodescoberta de GraphQL Query IDs** com cache local e recuperação automática em 404.
  - **Modo Economia de Rate Limit** (#517, #495, #487): pausa polling automaticamente após 3 min de inatividade + telemetria em tempo real de `req/min` + backoff exponencial em 429.
  - **Diagnóstico claro de conexão**: substitui `TD.core.defer.XMLHttpRequestError()` por detalhes acionáveis e botão de sincronização de cookies.
  - **Migração fácil**: importa diretamente o `OTDState.json` do OldTweetDeck antigo!
  - **Privacidade**: 100% local, zero telemetria — veja [PRIVACY.md](PRIVACY.md).

---

## Instalação

### Opção A — Chrome Web Store (Recomendado · Atualizações Automáticas)
Compatível com **Google Chrome, Microsoft Edge, Brave, Arc, Opera e Vivaldi**:

1. Instale com 1 clique pela [**Chrome Web Store**](https://chromewebstore.google.com/detail/opendeck/ckjdjjoihjmdcfnhmdbafklegbamlkfd).
2. Certifique-se de estar logado em `https://x.com`.
3. Abra [**https://x.com/i/tweetdeck**](https://x.com/i/tweetdeck) (ou clique no ícone do OpenDeck na barra de extensões).

### Opção B — Baixar Release ZIP Manual (Firefox ou Chromium sem loja)
1. Acesse [**Releases**](https://github.com/soupetersen/OpenDeck/releases/latest) e baixe:
   - `OpenDeck-Chrome.zip` para **Chrome, Edge, Brave, Opera, Vivaldi, Arc**
   - `OpenDeck-Firefox.zip` para **Firefox 128+**
2. Extraia o ZIP em uma pasta fixa no seu computador.
3. No **Chrome / Edge / Brave**: abra `chrome://extensions`, ative o **Modo do desenvolvedor**, clique em **Carregar sem compactação (Load unpacked)** e selecione a pasta extraída.
4. Logado em `x.com`, abra [**https://x.com/i/tweetdeck**](https://x.com/i/tweetdeck).

### Opção C — Compilar do código-fonte
Requer **Node.js 20+**.

```bash
npm install
npm run build
```

Isso gera `dist/` (Chrome/Edge/Brave) e `dist-firefox/` (Firefox 128+).

---

## Como Funcionam as Atualizações?

1. **Mudanças na API do X (automático em tempo real)**: Query IDs e o solver `x-client-transaction-id` se auto-corrigem direto do bundle ativo do `x.com`.
2. **Instalação via Chrome Web Store (automática)**: sempre que uma nova versão for publicada, o Chrome baixa em segundo plano e o OpenDeck mostra um pop-up na tela (**Atualizar e recarregar**) para aplicar em 1 clique. Também é possível forçar a verificação em **Configurações → Atualizações da Extensão → Verificar agora**.
3. **Instalação manual (unpacked)**: o OpenDeck verifica o GitHub Releases a cada 6 horas e avisa na barra lateral. Substitua a pasta (ou rode `git pull && npm run build`) e clique em **Recarregar extensão**.

---

## Créditos & Licença

Baseado no trabalho original de [dimdenGD/OldTweetDeck](https://github.com/dimdenGD/OldTweetDeck).  
Distribuído sob licença **MIT**.
