# OpenDeck

**OpenDeck** é um fork completamente modernizado do [OldTweetDeck](https://github.com/dimdenGD/OldTweetDeck) que substitui o bundle legado minificado de 2022 por uma interface web moderna em **React 19 + TypeScript + Vite + Tailwind CSS v4**, rodando 100% localmente dentro da extensão em `https://x.com/i/tweetdeck`.

## Principais Melhorias em Relação ao OldTweetDeck

- **UI 100% Moderna & Fluida**:
  - **Arrastar e soltar colunas** (`@dnd-kit`) pelo cabeçalho para reordenar livremente.
  - **Redimensionamento individual de largura** arrastando a borda direita de cada coluna (ou usando presets `S / M / L / XL`).
  - **Timelines virtualizadas** (`@tanstack/react-virtual`) para suportar centenas de posts em múltiplas colunas sem travar.
  - **3 Temas integrados**: Escuro (Dim), AMOLED (Preto puro) e Claro, com densidade e tamanho de fonte configuráveis.
  - **Proteção contra conflitos de CSS e RTL**: isola os estilos da interface e força `dir="ltr"`, resolvendo os bugs #581, #582 e #554.
- **Mais Tipos de Colunas & Power User**:
  - **Seguindo (Following)**, **Para Você (For You)**, **Tópicos algorítmicos**, **Notificações**, **Menções**, **Busca** (Latest / Top / Media / People), **Listas**, **Perfis**, **Itens Salvos (Bookmarks)** e **Explorar / Trends**.
  - **Filtros por coluna**: ocultar reposts, ocultar respostas, somente com mídia, somente verificados, curtidas mínimas e palavras silenciadas.
  - **Banner "N novos posts"**: evita puxar a rolagem enquanto você está lendo uma coluna.
  - **Player de vídeo moderno (HTML5 + HLS.js)**: resolve a quebra de reprodução de vídeos (#563) e inclui Lightbox de imagens com zoom.
  - **Composer completo**: criação de threads encadeadas, upload de imagens/vídeos com texto alternativo (ALT), reply, quote tweet, emojis e rascunhos locais.
  - **Atalhos de teclado**: `N` (novo post), `A` (adicionar coluna), `R` (atualizar tudo), `,` (configurações), `?` (atalhos), `Esc` (fechar).
- **Zero Dependências Externas & Mais Estabilidade**:
  - Remove downloads remotos do GitHub (~7 MB por abertura), remove `oldtd.org` e remove `tweetdeck.dimden.dev`.
  - **Solver local em sandbox MV3** (`public/solver.html`) suportando tanto o client Webpack quanto o novo client Vite do X (corrigindo a issue #537).
  - **Autodescoberta de GraphQL Query IDs** com cache local e recuperação automática em 404.
  - **Backoff exponencial em 429** e desaceleração automática (4x) em abas em segundo plano.
  - **Diagnóstico claro de conexão**: substitui o erro genérico `TD.core.defer.XMLHttpRequestError()` por detalhes acionáveis e botão de sincronização de cookies.
  - **Migração fácil**: importa diretamente o `OTDState.json` do OldTweetDeck antigo!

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
