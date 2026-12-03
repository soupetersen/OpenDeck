# OpenDeck

**OpenDeck** é um fork completamente modernizado do [OldTweetDeck](https://github.com/dimdenGD/OldTweetDeck) que substitui o bundle legado minificado de 2022 por uma interface web moderna em **React 19 + TypeScript + Vite + Tailwind CSS v4**, rodando 100% localmente dentro da extensão em `https://x.com/i/tweetdeck`.

## Principais Melhorias em Relação ao OldTweetDeck

- **UI 100% Moderna & Fluida**:
  - **Arrastar e soltar colunas** (`@dnd-kit`) pelo cabeçalho para reordenar livremente.
  - **Redimensionamento individual de largura** arrastando a borda direita de cada coluna (ou usando presets `S / M / L / XL`).
  - **Timelines virtualizadas** (`@tanstack/react-virtual`) para suportar centenas de posts em múltiplas colunas sem travar.
  - **3 Temas integrados**: Escuro (Dim), AMOLED (Preto puro) e Claro, com densidade e tamanho de fonte configuráveis.
  - **Proteção contra conflitos de CSS e RTL**: isola os estilos da interface e força `dir="ltr"`, resolvendo os bugs #581, #582 e #554.
- **Recursos Modernos do X (2025–2026)**:
  - **Artigos do X (X Articles)**: renderiza cards de artigos com modal leitor completo dentro do OpenDeck.
  - **Enquetes interativas (Polls)**: renderiza opções, permite votar direto da coluna e exibe barras de porcentagem animadas.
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
  - **Solver local em sandbox MV3** (`public/solver.html`) suportando tanto o client Webpack quanto o novo client Vite do X (#537).
  - **Autodescoberta de GraphQL Query IDs** com cache local e recuperação automática em 404.
  - **Modo Economia de Rate Limit** (#517, #495, #487): pausa polling automaticamente após 3 min de inatividade + telemetria em tempo real de `req/min` + backoff exponencial em 429.
  - **Diagnóstico claro de conexão**: substitui `TD.core.defer.XMLHttpRequestError()` por detalhes acionáveis e botão de sincronização de cookies.
  - **Migração fácil**: importa diretamente o `OTDState.json` do OldTweetDeck antigo!

---

## Como Funcionam as Atualizações?

1. **Mudanças na API do X (automático em tempo real)**:
   - Quando o X rotaciona Query IDs GraphQL ou muda o desafio `x-client-transaction-id`, o OpenDeck extrai os novos hashes e chaves direto do bundle ativo do `x.com` automaticamente — sem precisar reinstalar a extensão.
2. **Fixes e novidades no código da extensão**:
   - Por política de segurança do **Manifest V3**, extensões locais carregadas via *"Load unpacked"* não podem baixar e executar código JavaScript remoto automaticamente.
   - O OpenDeck verifica novas versões no GitHub a cada 6 horas e exibe um aviso discreto na barra lateral quando há atualização.
   - Para aplicar uma nova versão local:
     ```bash
     git pull
     npm run build
     ```
     E clique em **Recarregar extensão** em **Configurações → Atualizações da Extensão** (ou no ícone de recarregar em `chrome://extensions`).

---

## Instalação (Desenvolvimento / Carregar Extensão)

### Pré-requisitos
- Node.js 20+

### 1. Instalar dependências e compilar
```bash
npm install
npm run build
```

Isso gera:
- `dist/` — extensão pronta para **Chrome, Edge, Brave, Opera, Arc** (Manifest V3)
- `dist-firefox/` — extensão pronta para **Firefox 128+**

### 2. Carregar no Chrome / Edge / Brave
1. Acesse `chrome://extensions`
2. Ative o **Modo do desenvolvedor**
3. Clique em **Carregar sem compactação (Load unpacked)** e selecione a pasta `dist/`
4. Abra [https://x.com/i/tweetdeck](https://x.com/i/tweetdeck) (já logado em `x.com`)

### 3. Modo Preview Local (Desenvolvimento de UI)
Para testar e iterar na interface rapidamente fora do `x.com` com dados simulados:
```bash
npm run dev
```
Abra `http://localhost:5173`.

### 4. Empacotar ZIPs de Release & Rodar Testes
```bash
npm test
npm run pack
```

---

## Créditos & Licença

Baseado no trabalho original de [dimdenGD/OldTweetDeck](https://github.com/dimdenGD/OldTweetDeck).  
Distribuído sob licença **MIT**.
