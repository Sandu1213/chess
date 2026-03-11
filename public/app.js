import { Chess } from "/vendor/chess.js";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
const pieceMap = {
  p: "♟",
  r: "♜",
  n: "♞",
  b: "♝",
  q: "♛",
  k: "♚",
  P: "♙",
  R: "♖",
  N: "♘",
  B: "♗",
  Q: "♕",
  K: "♔",
};

const difficultyLabels = {
  easy: "入门",
  medium: "进阶",
  hard: "大师",
};

const startFen = new Chess().fen();
const root = document.querySelector("#app");

const state = {
  authForm: {
    nickname: "",
    password: "",
  },
  authModalOpen: false,
  authMode: "login",
  authPending: false,
  banner: {
    tone: "info",
    text: "点击白方棋子开始对局，支持悔棋、重开、全屏与账号积分。",
  },
  botTimer: null,
  difficulty: "medium",
  game: new Chess(),
  immersiveMode: false,
  isBotThinking: false,
  leaderboard: [],
  legalTargets: [],
  postAuthRedirect: null,
  scorePending: false,
  selectedSquare: null,
  snapshots: [startFen],
  user: null,
  winReported: false,
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeRedirectPath(path) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return null;
  }

  return path === "/leaderboard/" ? "/leaderboard" : path;
}

function getCurrentRoute() {
  return window.location.pathname === "/leaderboard" || window.location.pathname === "/leaderboard/"
    ? "/leaderboard"
    : "/";
}

function parseFenBoard(fen) {
  return fen
    .split(" ")[0]
    .split("/")
    .map((row) => {
      const expanded = [];

      for (const symbol of row) {
        const emptyCount = Number(symbol);

        if (Number.isNaN(emptyCount)) {
          expanded.push(symbol);
          continue;
        }

        for (let index = 0; index < emptyCount; index += 1) {
          expanded.push("");
        }
      }

      return expanded;
    });
}

function buildMovePairs(history) {
  const pairs = [];

  for (let index = 0; index < history.length; index += 2) {
    pairs.push({
      turn: index / 2 + 1,
      white: history[index],
      black: history[index + 1] || "",
    });
  }

  return pairs;
}

function getStatusText() {
  if (state.game.isCheckmate()) {
    return state.game.turn() === "b" ? "将死，你拿下了这一局。" : "将死，AI 赢下了这一局。";
  }

  if (state.game.isStalemate()) {
    return "和棋，无子可动。";
  }

  if (state.game.isDraw()) {
    return "和棋，当前局面满足和棋条件。";
  }

  if (state.isBotThinking) {
    return state.game.isCheck() ? "你已将军，AI 正在寻找应对手段。" : "AI 正在思考下一步。";
  }

  return state.game.isCheck() ? "轮到你落子，当前正在被将军。" : "轮到你落子，白方先行。";
}

function getBannerClassName() {
  if (!state.banner) {
    return "banner";
  }

  if (state.banner.tone === "success") {
    return "banner success";
  }

  if (state.banner.tone === "error") {
    return "banner error";
  }

  return "banner";
}

function moveHeuristic(move) {
  const pieceValues = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 0,
  };

  let score = 0;

  if (move.captured) {
    score += pieceValues[move.captured] + 50;
  }

  if (move.promotion) {
    score += pieceValues[move.promotion] + 80;
  }

  if (move.san.includes("+")) {
    score += 30;
  }

  if (move.san.includes("#")) {
    score += 1000;
  }

  return score;
}

function orderedMoves(game) {
  return game
    .moves({ verbose: true })
    .sort((left, right) => moveHeuristic(right) - moveHeuristic(left));
}

function getPositionalBonus(piece, color, rank, file) {
  const distanceToCenter = Math.abs(3.5 - file) + Math.abs(3.5 - rank);
  const centralized = Math.max(0, 4 - distanceToCenter);
  const advancement = color === "b" ? rank - 1 : 6 - rank;

  if (piece === "p") {
    return advancement * 6 + centralized * 4;
  }

  if (piece === "n" || piece === "b") {
    return centralized * 12;
  }

  if (piece === "r") {
    return advancement * 3 + centralized * 3;
  }

  if (piece === "q") {
    return centralized * 7;
  }

  if (piece === "k") {
    return -centralized * 10;
  }

  return 0;
}

function evaluateBoard(game) {
  if (game.isCheckmate()) {
    return game.turn() === "w" ? 100000 : -100000;
  }

  if (game.isDraw()) {
    return 0;
  }

  const pieceValues = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 0,
  };

  let score = 0;
  const board = game.board();

  for (let rank = 0; rank < board.length; rank += 1) {
    for (let file = 0; file < board[rank].length; file += 1) {
      const piece = board[rank][file];

      if (!piece) {
        continue;
      }

      const value = pieceValues[piece.type] + getPositionalBonus(piece.type, piece.color, rank, file);
      score += piece.color === "b" ? value : -value;
    }
  }

  const mobility = game.moves().length;
  score += game.turn() === "b" ? mobility * 2 : -mobility * 2;
  return score;
}

function minimax(game, depth, alpha, beta) {
  if (depth === 0 || game.isGameOver()) {
    return evaluateBoard(game);
  }

  const moves = orderedMoves(game);

  if (game.turn() === "b") {
    let value = Number.NEGATIVE_INFINITY;

    for (const move of moves) {
      game.move({ from: move.from, to: move.to, promotion: move.promotion });
      value = Math.max(value, minimax(game, depth - 1, alpha, beta));
      game.undo();
      alpha = Math.max(alpha, value);

      if (alpha >= beta) {
        break;
      }
    }

    return value;
  }

  let value = Number.POSITIVE_INFINITY;

  for (const move of moves) {
    game.move({ from: move.from, to: move.to, promotion: move.promotion });
    value = Math.min(value, minimax(game, depth - 1, alpha, beta));
    game.undo();
    beta = Math.min(beta, value);

    if (alpha >= beta) {
      break;
    }
  }

  return value;
}

function chooseBotMove(fen, difficulty) {
  const game = new Chess(fen);
  const legalMoves = game.moves({ verbose: true });

  if (legalMoves.length === 0) {
    return null;
  }

  if (difficulty === "easy") {
    return legalMoves[Math.floor(Math.random() * legalMoves.length)];
  }

  const candidateDepth = difficulty === "hard" ? (legalMoves.length <= 12 ? 3 : 2) : 1;
  const scoredMoves = legalMoves.map((move) => {
    game.move({ from: move.from, to: move.to, promotion: move.promotion });
    const score = minimax(
      game,
      Math.max(0, candidateDepth - 1),
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    );
    game.undo();
    return { move, score };
  });

  scoredMoves.sort((left, right) => right.score - left.score);

  if (difficulty === "medium") {
    const candidates = scoredMoves.slice(0, Math.min(3, scoredMoves.length));
    return candidates[Math.floor(Math.random() * candidates.length)].move;
  }

  return scoredMoves[0].move;
}

function renderBoard() {
  const board = parseFenBoard(state.game.fen());
  const legalTargets = new Set(state.legalTargets);

  return board
    .map((row, rowIndex) =>
      row
        .map((piece, fileIndex) => {
          const rank = 8 - rowIndex;
          const square = `${files[fileIndex]}${rank}`;
          const isDark = (rowIndex + fileIndex) % 2 === 1;
          const isSelected = state.selectedSquare === square;
          const disabled = state.isBotThinking || state.scorePending;
          const pieceClass = piece ? (piece === piece.toUpperCase() ? "white" : "black") : "";

          return `
            <button
              class="square ${isDark ? "dark" : "light"} ${isSelected ? "selected" : ""} ${disabled ? "disabled" : ""}"
              data-action="square"
              data-square="${square}"
              aria-label="棋盘位置 ${square}"
              ${disabled ? "disabled" : ""}
            >
              ${fileIndex === 0 ? `<span class="square-label-rank">${rank}</span>` : ""}
              ${rank === 1 ? `<span class="square-label-file">${files[fileIndex]}</span>` : ""}
              ${legalTargets.has(square) ? '<span class="square-marker"></span>' : ""}
              <span class="square-piece ${pieceClass}">${pieceMap[piece] || ""}</span>
            </button>
          `;
        })
        .join(""),
    )
    .join("");
}

function renderMoveList() {
  const movePairs = buildMovePairs(state.game.history());

  if (movePairs.length === 0) {
    return '<div class="move-empty">开始走子后，这里会展示白方与 AI 的每一步。</div>';
  }

  return movePairs
    .map(
      (pair) => `
        <div class="move-row">
          <span class="move-turn">${pair.turn}.</span>
          <span class="move-token">${escapeHtml(pair.white)}</span>
          <span class="move-token">${escapeHtml(pair.black || "-")}</span>
        </div>
      `,
    )
    .join("");
}

function renderLeaderboardRows() {
  if (state.leaderboard.length === 0) {
    return '<div class="leaderboard-empty">目前还没有满足条件的账号上榜。</div>';
  }

  return state.leaderboard
    .map(
      (entry, index) => `
        <div class="leaderboard-row ${entry.id === state.user?.id ? "current" : ""}">
          <span class="leaderboard-rank">#${index + 1}</span>
          <span>${escapeHtml(entry.nickname)}</span>
          <span class="muted">${escapeHtml(entry.ip)}</span>
          <span class="leaderboard-row-score">${entry.score}</span>
        </div>
      `,
    )
    .join("");
}

function renderTopbar(route) {
  return `
    <header class="topbar">
      <div class="topbar-left">
        <a class="brand" href="/" data-nav="/">
          <span class="brand-mark">K</span>
          <span class="brand-copy">
            <span class="brand-kicker">Knightline</span>
            <span class="brand-title">Chess Arena</span>
          </span>
        </a>
        <nav class="menu">
          <button class="menu-item ${route === "/" ? "active" : ""}" data-nav="/">对局大厅</button>
          <button class="menu-item ${route === "/leaderboard" ? "active" : ""}" data-action="open-leaderboard">排行榜</button>
        </nav>
      </div>
      <div class="topbar-right">
        ${
          state.user
            ? `
              <div class="user-chip">
                <strong>${escapeHtml(state.user.nickname)}</strong>
                <span>当前积分 ${state.user.score} · 最近 IP ${escapeHtml(state.user.lastIp)}</span>
              </div>
              <button class="ghost-button" data-action="logout" ${state.authPending ? "disabled" : ""}>${state.authPending ? "处理中..." : "退出登录"}</button>
            `
            : '<button class="auth-button" data-action="open-auth" data-mode="login">登录 / 注册</button>'
        }
      </div>
    </header>
  `;
}

function renderAccountStrip() {
  if (!state.user) {
    return `
      <section class="account-strip card-inline">
        <div>
          <p class="card-title">账号与排行榜</p>
          <p class="card-copy">右上角已集成登录与注册入口。登录后可累计胜场积分，达到 10 分即可查看排行榜。</p>
        </div>
        <button class="auth-button compact" data-action="open-auth" data-mode="register">立即登录 / 注册</button>
      </section>
    `;
  }

  const scoreGap = Math.max(0, 10 - state.user.score);
  const progress = Math.min(100, (state.user.score / 10) * 100);

  return `
      <section class="account-strip card-inline">
        <div>
          <p class="card-title">账号状态</p>
          <h2 class="account-title">${escapeHtml(state.user.nickname)} · ${state.user.score} 分</h2>
          <p class="card-copy">${scoreGap === 0 ? "你已解锁排行榜，点击顶部菜单即可进入新页面查看名次。" : `再赢 ${scoreGap} 局即可解锁排行榜查看权限。`}</p>
        </div>
        <div class="progress-card">
          <div class="progress-meta"><span>解锁进度</span><span>${state.user.score}/10</span></div>
          <div class="progress"><div class="progress-bar" style="width:${progress}%"></div></div>
          <p class="card-copy small">最近登录 IP：${escapeHtml(state.user.lastIp)}</p>
        </div>
      </section>
  `;
}

function renderHomeView() {
  const movePairs = buildMovePairs(state.game.history());
  const canUndo = state.snapshots.length > 1 && !state.scorePending;

  return `
    <main class="page">
      ${renderTopbar("/")}
      <section class="shell">
        <div class="shell-inner single-column">
          <div class="hero-block">
            <div class="hero-badge"><span class="hero-badge-dot"></span>Online Chess Match</div>
            <h1 class="hero-title">在线国际象棋对局大厅</h1>
            <p class="hero-subtitle">与三档 AI 实时对弈，支持悔棋、重开、账号积分、排行榜与沉浸式全屏对局。排行榜已移入顶部菜单，并要求登录后查看。</p>
            <div class="pill-row">
              <span class="pill">三档难度</span>
              <span class="pill">悔棋 / 重开</span>
              <span class="pill">登录解锁排行榜</span>
              <span class="pill">全屏对局</span>
            </div>
          </div>

          ${renderAccountStrip()}

          <div class="content-grid wide">
            <div class="game-stack">
              <section class="card status-card">
                <div>
                  <p class="card-title">当前状态</p>
                  <p class="card-strong">${escapeHtml(getStatusText())}</p>
                </div>
                <div class="card-meta right-align">
                  <p>执棋方：你使用白棋</p>
                  <p>AI 难度：${difficultyLabels[state.difficulty]}</p>
                </div>
              </section>

              ${state.banner ? `<section class="${getBannerClassName()}">${escapeHtml(state.banner.text)}</section>` : ""}

              <section class="board-stage">
                <div class="board-shell">
                  <div class="board">${renderBoard()}</div>
                </div>
              </section>

              <div class="control-grid">
                <section class="card">
                  <p class="card-title">AI 难度</p>
                  <div class="difficulty-list">
                    ${Object.entries(difficultyLabels)
                      .map(([key, label]) => `<button class="difficulty-pill ${state.difficulty === key ? "active" : ""}" data-action="set-difficulty" data-difficulty="${key}">${label}</button>`)
                      .join("")}
                  </div>
                </section>

                <div class="actions">
                  <button class="secondary-button" data-action="undo" ${canUndo && !state.isBotThinking ? "" : "disabled"}>悔棋</button>
                  <button class="primary-button" data-action="restart" ${state.scorePending ? "disabled" : ""}>重开</button>
                  <button class="ghost-button accent" data-action="enter-immersive">全屏对局</button>
                </div>
              </div>
            </div>

            <aside class="side-stack">
              <section class="card">
                <div class="info-head">
                  <div>
                    <p class="card-title">对局信息</p>
                    <div class="stat-number">${movePairs.length}</div>
                    <p class="card-copy small">已完成回合数</p>
                  </div>
                  <div class="card-meta right-align">
                    <p>${state.isBotThinking ? "AI 思考中" : "等待你的落子"}</p>
                    <p>${state.user ? `当前积分 ${state.user.score}` : "游客对局不累计积分"}</p>
                  </div>
                </div>
              </section>

              <section class="card">
                <p class="card-title">着法记录</p>
                <p class="card-copy small">最近对局回合会实时展示在这里。</p>
                <div class="list-card">${renderMoveList()}</div>
              </section>
            </aside>
          </div>
        </div>
      </section>
    </main>
  `;
}
function renderLeaderboardView() {
  return `
    <main class="page">
      ${renderTopbar("/leaderboard")}
      <section class="shell">
        <div class="leaderboard-layout">
          <header class="leaderboard-header card-inline">
            <div>
              <p class="card-title">排行榜</p>
              <h1 class="hero-title small">Top 30 对局榜</h1>
              <p class="hero-subtitle small">这里展示积分达到 10 分的账号。该页面为独立页面，并要求登录后查看。</p>
            </div>
            <div class="progress-card compact">
              <p class="card-strong compact">${escapeHtml(state.user?.nickname || "未登录")}</p>
              <p class="card-copy small">当前积分 ${state.user?.score ?? 0} · 最近 IP ${escapeHtml(state.user?.lastIp || "-")}</p>
              <button class="ghost-button" data-nav="/">返回对局</button>
            </div>
          </header>

          ${state.banner ? `<section class="${getBannerClassName()}">${escapeHtml(state.banner.text)}</section>` : ""}

          <section class="card leaderboard-panel">
            <div class="leaderboard-table ${state.leaderboard.length ? "with-data" : ""}">
              ${state.leaderboard.length ? '<div class="leaderboard-head"><span>排名</span><span>昵称</span><span>IP 地址</span><span class="align-right">积分</span></div>' : ""}
              ${renderLeaderboardRows()}
            </div>
          </section>
        </div>
      </section>
    </main>
  `;
}

function renderAuthModal() {
  if (!state.authModalOpen) {
    return "";
  }

  return `
    <div class="modal-backdrop">
      <div class="modal-hit" data-action="close-auth"></div>
      <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div class="modal-top">
          <div>
            <p class="card-title">账号入口</p>
            <h2 class="modal-title" id="auth-title">${state.authMode === "login" ? "登录继续对局" : "注册新账号"}</h2>
            <p class="card-copy">登录后可累计积分，并在达到条件后查看排行榜页面。</p>
          </div>
          <button class="ghost-button" data-action="close-auth">关闭</button>
        </div>

        <div class="modal-tabs">
          <button class="tab-button ${state.authMode === "login" ? "active" : ""}" data-action="switch-auth" data-mode="login">登录</button>
          <button class="tab-button ${state.authMode === "register" ? "active" : ""}" data-action="switch-auth" data-mode="register">注册</button>
        </div>

        <form class="auth-form" id="auth-form">
          <label class="field-label">
            <span>昵称</span>
            <input class="field-input" name="nickname" value="${escapeHtml(state.authForm.nickname)}" maxlength="20" placeholder="例如 KnightDuke" required />
          </label>
          <label class="field-label">
            <span>密码</span>
            <input class="field-input" type="password" name="password" value="${escapeHtml(state.authForm.password)}" minlength="6" maxlength="32" placeholder="6-32 位密码" required />
          </label>
          <button class="primary-button block" type="submit" ${state.authPending ? "disabled" : ""}>${state.authPending ? "处理中..." : state.authMode === "login" ? "立即登录" : "立即注册"}</button>
        </form>
      </section>
    </div>
  `;
}

function renderImmersiveOverlay() {
  if (!state.immersiveMode || getCurrentRoute() !== "/") {
    return "";
  }

  const canUndo = state.snapshots.length > 1 && !state.scorePending;

  return `
    <div class="immersive-overlay">
      <div class="immersive-shell">
        <section class="immersive-header">
          <div>
            <p class="card-title">全屏对局</p>
            <p class="card-strong">${escapeHtml(getStatusText())}</p>
            ${state.banner ? `<p class="card-copy small">${escapeHtml(state.banner.text)}</p>` : ""}
          </div>
          <div class="card-meta right-align">
            <p>AI 难度：${difficultyLabels[state.difficulty]}</p>
            <p>${state.user ? `${escapeHtml(state.user.nickname)} · ${state.user.score} 分` : "游客模式"}</p>
          </div>
        </section>

        <div class="immersive-board-wrap">
          <div class="board-shell immersive-board">
            <div class="board">${renderBoard()}</div>
          </div>
        </div>

        <div class="immersive-actions">
          <button class="secondary-button" data-action="undo" ${canUndo && !state.isBotThinking ? "" : "disabled"}>悔棋</button>
          <button class="primary-button" data-action="restart" ${state.scorePending ? "disabled" : ""}>重开</button>
          <button class="ghost-button accent" data-action="close-immersive">取消全屏</button>
        </div>
      </div>
    </div>
  `;
}

function render() {
  root.innerHTML = `${getCurrentRoute() === "/leaderboard" ? renderLeaderboardView() : renderHomeView()}${renderAuthModal()}${renderImmersiveOverlay()}`;
  document.body.classList.toggle("overlay-open", state.authModalOpen || state.immersiveMode);
}

function resetSelection() {
  state.selectedSquare = null;
  state.legalTargets = [];
}

function clearTimer() {
  if (state.botTimer) {
    window.clearTimeout(state.botTimer);
    state.botTimer = null;
  }
}

function pushSnapshot() {
  state.snapshots = [...state.snapshots, state.game.fen()];
}

function openAuthModal(mode, redirectPath = null) {
  state.authMode = mode;
  state.authModalOpen = true;
  state.postAuthRedirect = normalizeRedirectPath(redirectPath);
  render();
}

function closeAuthModal() {
  state.authModalOpen = false;
  state.postAuthRedirect = null;
  render();
}

async function fetchJson(url, options = {}) {
  const headers = { ...(options.headers || {}) };

  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(payload.message || "请求失败。");
    error.status = response.status;
    throw error;
  }

  return payload;
}

async function refreshSession() {
  const payload = await fetchJson("/api/session");
  state.user = payload.user || null;
}

async function refreshLeaderboard() {
  const payload = await fetchJson("/api/leaderboard", { cache: "no-store" });
  state.leaderboard = payload.leaderboard || [];
}

async function navigate(path, options = {}) {
  const route = normalizeRedirectPath(path) || "/";
  const target = route === "/leaderboard" ? "/leaderboard" : "/";

  if (target !== "/") {
    state.immersiveMode = false;
  }

  if (options.replace) {
    window.history.replaceState({}, "", target);
  } else if (window.location.pathname !== target) {
    window.history.pushState({}, "", target);
  }

  await syncRoute();
}

function applyQueryModalIntent() {
  const params = new URLSearchParams(window.location.search);
  const auth = params.get("auth");

  if (auth !== "login" && auth !== "register") {
    return;
  }

  state.authMode = auth;
  state.authModalOpen = true;
  state.postAuthRedirect = normalizeRedirectPath(params.get("redirect"));
  params.delete("auth");
  params.delete("redirect");
  const nextQuery = params.toString();
  window.history.replaceState({}, "", `${getCurrentRoute()}${nextQuery ? `?${nextQuery}` : ""}`);
}

async function syncRoute() {
  applyQueryModalIntent();

  if (getCurrentRoute() === "/leaderboard") {
    if (!state.user) {
      state.banner = {
        tone: "info",
        text: "请先登录后查看排行榜。",
      };
      state.authMode = "login";
      state.authModalOpen = true;
      state.postAuthRedirect = "/leaderboard";
      window.history.replaceState({}, "", "/");
      render();
      return;
    }

    try {
      await refreshLeaderboard();
    } catch (error) {
      state.banner = {
        tone: "error",
        text: error.message || "排行榜加载失败。",
      };
    }
  }

  render();
}
function scheduleBotMove() {
  clearTimer();
  state.isBotThinking = true;
  render();

  state.botTimer = window.setTimeout(async () => {
    if (state.game.turn() !== "b" || state.game.isGameOver()) {
      state.isBotThinking = false;
      render();
      return;
    }

    const botMove = chooseBotMove(state.game.fen(), state.difficulty);

    if (!botMove) {
      state.isBotThinking = false;
      render();
      await handleGameOver();
      return;
    }

    state.game.move({
      from: botMove.from,
      to: botMove.to,
      promotion: botMove.promotion,
    });
    pushSnapshot();
    state.isBotThinking = false;
    resetSelection();
    render();

    if (state.game.isGameOver()) {
      await handleGameOver();
    }
  }, 520);
}

function handleSquareClick(square) {
  if (state.game.turn() !== "w" || state.isBotThinking || state.scorePending) {
    return;
  }

  const clickedPiece = state.game.get(square);

  if (!state.selectedSquare) {
    if (clickedPiece?.color === "w") {
      state.selectedSquare = square;
      state.legalTargets = state.game.moves({ square, verbose: true }).map((move) => move.to);
      render();
    }
    return;
  }

  if (state.selectedSquare === square) {
    resetSelection();
    render();
    return;
  }

  if (clickedPiece?.color === "w") {
    state.selectedSquare = square;
    state.legalTargets = state.game.moves({ square, verbose: true }).map((move) => move.to);
    render();
    return;
  }

  const move = state.game.move({
    from: state.selectedSquare,
    to: square,
    promotion: "q",
  });

  if (!move) {
    return;
  }

  pushSnapshot();
  resetSelection();
  render();

  if (state.game.isGameOver()) {
    void handleGameOver();
    return;
  }

  scheduleBotMove();
}

function handleUndo() {
  clearTimer();
  state.isBotThinking = false;

  const historyLength = state.game.history().length;

  if (historyLength === 0) {
    return;
  }

  const stepsToUndo = state.game.turn() === "w" ? 2 : 1;
  const actualSteps = Math.min(historyLength, stepsToUndo);
  const nextSnapshotLength = Math.max(1, state.snapshots.length - actualSteps);
  const nextFen = state.snapshots[nextSnapshotLength - 1];

  state.game.load(nextFen);
  state.snapshots = state.snapshots.slice(0, nextSnapshotLength);
  resetSelection();
  state.banner = {
    tone: "info",
    text: "已悔棋，你可以重新组织这一波攻势。",
  };
  render();
}

function handleRestart() {
  clearTimer();
  state.isBotThinking = false;
  state.winReported = false;
  state.game = new Chess();
  state.snapshots = [state.game.fen()];
  resetSelection();
  state.banner = {
    tone: "info",
    text: "新对局已开始，祝你这一盘旗开得胜。",
  };
  render();
}

async function handleGameOver() {
  const playerWon = state.game.isCheckmate() && state.game.turn() === "b";

  if (playerWon) {
    if (!state.user) {
      state.banner = {
        tone: "success",
        text: "你赢了。登录或注册后即可累计积分，并在达到 10 分后查看排行榜。",
      };
      render();
      return;
    }

    if (state.winReported) {
      render();
      return;
    }

    state.winReported = true;
    state.scorePending = true;
    render();

    try {
      const payload = await fetchJson("/api/game/win", { method: "POST" });
      state.user = payload.user || state.user;
      state.leaderboard = payload.leaderboard || state.leaderboard;
      const gap = Math.max(0, 10 - state.user.score);
      state.banner = {
        tone: "success",
        text:
          gap === 0
            ? "胜利，积分 +1。你已解锁排行榜，可从顶部菜单查看。"
            : `胜利，积分 +1。再赢 ${gap} 局即可进入排行榜。`,
      };
    } catch (error) {
      state.banner = {
        tone: "error",
        text: `你赢了，但积分写入失败：${error.message}`,
      };
    } finally {
      state.scorePending = false;
      render();
    }

    return;
  }

  state.banner = {
    tone: state.game.isCheckmate() ? "error" : "info",
    text: state.game.isCheckmate()
      ? "本局结束，AI 获胜。试试悔棋、切换难度，或直接重开一局。"
      : "本局和棋。你可以悔棋继续，也可以直接重开新局。",
  };
  render();
}

async function handleAuthSubmit() {
  state.authPending = true;
  render();

  try {
    const payload = await fetchJson(`/api/auth/${state.authMode}`, {
      method: "POST",
      body: JSON.stringify(state.authForm),
    });

    state.user = payload.user || null;
    state.authPending = false;
    state.authModalOpen = false;
    state.authForm.password = "";
    state.banner = {
      tone: "success",
      text:
        state.authMode === "register"
          ? "注册成功。胜利积分将从当前账号开始累计。"
          : `欢迎回来，${state.user.nickname}。`,
    };

    const redirectPath = state.postAuthRedirect;
    state.postAuthRedirect = null;

    if (redirectPath) {
      await navigate(redirectPath);
      return;
    }
  } catch (error) {
    state.banner = {
      tone: "error",
      text: error.message,
    };
  } finally {
    state.authPending = false;
    render();
  }
}

async function handleLogout() {
  state.authPending = true;
  render();

  try {
    await fetchJson("/api/auth/logout", { method: "POST" });
    state.user = null;
    state.leaderboard = [];
    state.banner = {
      tone: "info",
      text: "你已退出登录，当前仍可继续进行游客对局。",
    };

    if (getCurrentRoute() === "/leaderboard") {
      await navigate("/", { replace: true });
      return;
    }
  } catch (error) {
    state.banner = {
      tone: "error",
      text: error.message,
    };
  } finally {
    state.authPending = false;
    render();
  }
}

async function handleOpenLeaderboard() {
  if (!state.user) {
    state.banner = {
      tone: "info",
      text: "登录后即可查看排行榜。",
    };
    openAuthModal("login", "/leaderboard");
    return;
  }

  await navigate("/leaderboard");
}
root.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }

  const navTarget = event.target.closest("[data-nav]");

  if (navTarget) {
    event.preventDefault();
    void navigate(navTarget.getAttribute("data-nav") || navTarget.getAttribute("href") || "/");
    return;
  }

  const target = event.target.closest("[data-action]");

  if (!target) {
    return;
  }

  const { action, difficulty, mode, square } = target.dataset;

  if (action === "square" && square) {
    handleSquareClick(square);
    return;
  }

  if (action === "undo") {
    handleUndo();
    return;
  }

  if (action === "restart") {
    handleRestart();
    return;
  }

  if (action === "open-auth") {
    openAuthModal(mode === "register" ? "register" : "login");
    return;
  }

  if (action === "switch-auth" && mode) {
    state.authMode = mode;
    render();
    return;
  }

  if (action === "close-auth") {
    closeAuthModal();
    return;
  }

  if (action === "logout") {
    void handleLogout();
    return;
  }

  if (action === "set-difficulty" && difficulty) {
    state.difficulty = difficulty;
    state.banner = {
      tone: "info",
      text: `难度已切换为 ${difficultyLabels[difficulty]}，新的 AI 策略会立刻生效。`,
    };
    render();
    return;
  }

  if (action === "enter-immersive") {
    state.immersiveMode = true;
    render();
    return;
  }

  if (action === "close-immersive") {
    state.immersiveMode = false;
    render();
    return;
  }

  if (action === "open-leaderboard") {
    void handleOpenLeaderboard();
  }
});

root.addEventListener("input", (event) => {
  const target = event.target;

  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  if (target.name === "nickname" || target.name === "password") {
    state.authForm[target.name] = target.value;
  }
});

root.addEventListener("submit", (event) => {
  const target = event.target;

  if (!(target instanceof HTMLFormElement) || target.id !== "auth-form") {
    return;
  }

  event.preventDefault();
  void handleAuthSubmit();
});

window.addEventListener("popstate", () => {
  void syncRoute();
});

window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") {
    return;
  }

  if (state.authModalOpen) {
    closeAuthModal();
    return;
  }

  if (state.immersiveMode) {
    state.immersiveMode = false;
    render();
  }
});

async function bootstrap() {
  try {
    await refreshSession();
  } catch {
    state.banner = {
      tone: "error",
      text: "账号状态初始化失败，请稍后刷新重试。",
    };
  }

  await syncRoute();
}

bootstrap();
