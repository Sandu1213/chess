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

const boardThemeLabels = {
  wood: "木纹色",
  monochrome: "黑白色",
  color: "彩色",
};

const pieceValues = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

const state = {
  authPending: false,
  authForm: {
    nickname: "",
    password: "",
  },
  authMode: "register",
  banner: {
    tone: "info",
    text: "点击白方棋子开始对局，支持悔棋、重开与难度切换。",
  },
  boardTheme: "wood",
  botTimer: null,
  difficulty: "medium",
  game: new Chess(),
  isBotThinking: false,
  leaderboard: [],
  legalTargets: [],
  scorePending: false,
  selectedSquare: null,
  snapshots: [new Chess().fen()],
  user: null,
  victoryEffectActive: false,
  victoryEffectTick: 0,
  victoryTimer: null,
  winReported: false,
};

const root = document.querySelector("#app");

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function toPromotionPiece(promotion) {
  if (promotion === "q" || promotion === "r" || promotion === "b" || promotion === "n") {
    return promotion;
  }

  return undefined;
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

function moveToBotMove(move) {
  return {
    from: move.from,
    to: move.to,
    promotion: toPromotionPiece(move.promotion),
    san: move.san,
  };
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

  let score = 0;
  const board = game.board();

  for (let rank = 0; rank < board.length; rank += 1) {
    for (let file = 0; file < board[rank].length; file += 1) {
      const piece = board[rank][file];

      if (!piece) {
        continue;
      }

      const value =
        pieceValues[piece.type] + getPositionalBonus(piece.type, piece.color, rank, file);

      score += piece.color === "b" ? value : -value;
    }
  }

  const mobility = game.moves().length;
  score += game.turn() === "b" ? mobility * 2 : -mobility * 2;

  return score;
}

function moveHeuristic(move) {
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

function minimax(game, depth, alpha, beta) {
  if (depth === 0 || game.isGameOver()) {
    return evaluateBoard(game);
  }

  const moves = orderedMoves(game);

  if (game.turn() === "b") {
    let value = Number.NEGATIVE_INFINITY;

    for (const move of moves) {
      game.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion,
      });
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
    game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });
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
    return moveToBotMove(legalMoves[Math.floor(Math.random() * legalMoves.length)]);
  }

  const candidateDepth =
    difficulty === "hard"
      ? legalMoves.length <= 12
        ? 3
        : 2
      : 1;

  const scoredMoves = legalMoves.map((move) => {
    game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });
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
    return moveToBotMove(candidates[Math.floor(Math.random() * candidates.length)].move);
  }

  return moveToBotMove(scoredMoves[0].move);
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
  const game = state.game;

  if (game.isCheckmate()) {
    return game.turn() === "b" ? "将死！你赢下了这盘对局。" : "将死！机器人拿下了本局。";
  }

  if (game.isStalemate()) {
    return "和棋：无子可动。";
  }

  if (game.isDraw()) {
    return "和棋：当前局面满足和棋条件。";
  }

  if (state.isBotThinking) {
    return game.isCheck() ? "你已将军，机器人正在思考应对。" : "机器人正在思考下一步。";
  }

  return game.isCheck() ? "轮到你，当前正在被将军。" : "轮到你落子，白方先行。";
}

function renderBoard() {
  const board = parseFenBoard(state.game.fen());
  const legalTargetSet = new Set(state.legalTargets);

  return board
    .map((row, rowIndex) =>
      row
        .map((piece, fileIndex) => {
          const rank = 8 - rowIndex;
          const square = `${files[fileIndex]}${rank}`;
          const isDark = (rowIndex + fileIndex) % 2 === 1;
          const isSelected = state.selectedSquare === square;
          const isLegalTarget = legalTargetSet.has(square);

          return `
            <button
              class="square ${isDark ? "dark" : "light"} ${isSelected ? "selected" : ""} ${state.isBotThinking || state.scorePending ? "disabled" : ""}"
              data-action="square"
              data-square="${square}"
              aria-label="棋盘位置 ${square}"
              ${state.isBotThinking || state.scorePending ? "disabled" : ""}
            >
              ${fileIndex === 0 ? `<span class="square-label-rank">${rank}</span>` : ""}
              ${rank === 1 ? `<span class="square-label-file">${files[fileIndex]}</span>` : ""}
              ${isLegalTarget ? `<span class="square-marker"></span>` : ""}
              <span class="square-piece ${piece ? (piece === piece.toUpperCase() ? "white" : "black") : ""}">
                ${pieceMap[piece] || ""}
              </span>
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
    return `<div class="move-empty">开始走子后，这里会展示白方与机器人的每一步。</div>`;
  }

  return movePairs
    .map(
      (pair) => `
        <div class="move-row">
          <span class="card-strong" style="margin:0;font-size:16px;">${pair.turn}.</span>
          <span class="move-token">${escapeHtml(pair.white)}</span>
          <span class="move-token">${escapeHtml(pair.black || "—")}</span>
        </div>
      `,
    )
    .join("");
}

function renderAuthPanel() {
  if (state.user) {
    const gap = Math.max(0, 10 - state.user.score);
    const progress = Math.min(100, (state.user.score / 10) * 100);

    return `
      <section class="card">
        <p class="card-title">账号中心</p>
        <div class="card-strong" style="font-size:32px;">${escapeHtml(state.user.nickname)}</div>
        <p class="card-meta">当前积分 ${state.user.score} · 最近 IP ${escapeHtml(state.user.lastIp)}</p>
        <div class="card" style="margin-top:16px;background:rgba(52,211,153,0.08);border-color:rgba(52,211,153,0.16);padding:16px;">
          <div style="display:flex;justify-content:space-between;gap:12px;font-size:14px;color:#e2e8f0;">
            <span>排行榜门槛</span>
            <span>${state.user.score}/10</span>
          </div>
          <div class="progress">
            <div class="progress-bar" style="width:${progress}%"></div>
          </div>
          <p class="card-meta" style="margin-top:12px;">
            ${
              gap === 0
                ? "你已具备上榜资格，继续冲击前 30 名。"
                : `再赢 ${gap} 局即可进入排行榜。`
            }
          </p>
        </div>
        <button class="secondary-button" data-action="logout" style="margin-top:18px;">
          ${state.authPending ? "处理中..." : "退出登录"}
        </button>
      </section>
    `;
  }

  return `
    <section class="card">
      <p class="card-title">注册 / 登录</p>
      <h2 class="hero-title" style="font-size:32px;margin-top:12px;">固定昵称，累计积分</h2>
      <p class="hero-subtitle" style="font-size:14px;margin-top:12px;max-width:none;">
        注册后，胜利积分会绑定到你的昵称，并在达到 10 分后参与排行榜展示。
      </p>
      <div class="mode-switch" style="margin-top:18px;">
        <button class="mode-button ${state.authMode === "register" ? "active" : ""}" data-action="set-auth-mode" data-mode="register">注册</button>
        <button class="mode-button ${state.authMode === "login" ? "active" : ""}" data-action="set-auth-mode" data-mode="login">登录</button>
      </div>
      <form class="auth-form" id="auth-form">
        <label class="field-label">
          <span>昵称</span>
          <input class="field-input" name="nickname" value="${escapeHtml(state.authForm.nickname)}" maxlength="20" placeholder="如：KnightDuke" required />
        </label>
        <label class="field-label">
          <span>密码</span>
          <input class="field-input" type="password" name="password" value="${escapeHtml(state.authForm.password)}" minlength="6" placeholder="至少 6 位" required />
        </label>
        <button class="primary-button" type="submit">${state.authPending ? "处理中..." : state.authMode === "register" ? "立即注册" : "立即登录"}</button>
      </form>
    </section>
  `;
}

function renderLeaderboard() {
  if (state.leaderboard.length === 0) {
    return `<div class="leaderboard-empty">还没有用户达到 10 分，成为第一个冲榜的人吧。</div>`;
  }

  return state.leaderboard
    .map((entry, index) => {
      const rankLabel = ["🥇", "🥈", "🥉"][index] || `#${index + 1}`;
      return `
        <div class="leaderboard-row ${entry.id === state.user?.id ? "current" : ""}">
          <span>${rankLabel}</span>
          <span>${escapeHtml(entry.nickname)}</span>
          <span class="muted">${escapeHtml(entry.ip)}</span>
          <span class="leaderboard-row-score">${entry.score}</span>
        </div>
      `;
    })
    .join("");
}

function renderVictoryEffect() {
  const sparks = [
    { x: "12%", y: "16%", delay: "0.02s", size: "10px" },
    { x: "24%", y: "8%", delay: "0.08s", size: "14px" },
    { x: "38%", y: "18%", delay: "0.16s", size: "12px" },
    { x: "52%", y: "10%", delay: "0.12s", size: "11px" },
    { x: "68%", y: "16%", delay: "0.06s", size: "15px" },
    { x: "82%", y: "12%", delay: "0.2s", size: "10px" },
    { x: "16%", y: "76%", delay: "0.1s", size: "13px" },
    { x: "30%", y: "86%", delay: "0.18s", size: "10px" },
    { x: "48%", y: "80%", delay: "0.03s", size: "16px" },
    { x: "64%", y: "88%", delay: "0.14s", size: "12px" },
    { x: "78%", y: "78%", delay: "0.09s", size: "11px" },
    { x: "90%", y: "66%", delay: "0.22s", size: "13px" },
  ];

  return `
    <div class="victory-layer" data-victory="${state.victoryEffectTick}">
      <div class="victory-glow"></div>
      <div class="victory-ring"></div>
      ${sparks
        .map(
          (spark) => `
            <span
              class="victory-spark"
              style="left:${spark.x};top:${spark.y};--delay:${spark.delay};--size:${spark.size};"
            ></span>
          `,
        )
        .join("")}
      <div class="victory-badge">
        <span class="victory-badge-kicker">Checkmate</span>
        <strong>胜利！</strong>
      </div>
    </div>
  `;
}

function clearVictoryEffect(options = {}) {
  if (state.victoryTimer) {
    window.clearTimeout(state.victoryTimer);
    state.victoryTimer = null;
  }

  state.victoryEffectActive = false;

  if (options.render) {
    render();
  }
}

function triggerVictoryEffect() {
  if (state.victoryTimer) {
    window.clearTimeout(state.victoryTimer);
  }

  state.victoryEffectActive = true;
  state.victoryEffectTick = Date.now();
  state.victoryTimer = window.setTimeout(() => {
    state.victoryTimer = null;
    state.victoryEffectActive = false;
    render();
  }, 2600);
}

function render() {
  const movePairs = buildMovePairs(state.game.history());
  const bannerTone = state.banner?.tone || "info";

  root.innerHTML = `
    <main class="page">
      <section class="shell">
        <div class="shell-inner">
          <div class="main-stack">
            <div>
              <div class="hero-badge"><span class="hero-badge-dot"></span>Knightline Chess Arena</div>
              <h1 class="hero-title" style="margin-top:18px;">现代化国际象棋对战网站</h1>
              <p class="hero-subtitle" style="margin-top:16px;">
                与三档 AI 机器人实时对练，支持悔棋、重开、注册积分与排行榜。每次胜利积 1 分，满 10 分即可冲榜，实时展示昵称、IP 与分数。
              </p>
              <div style="margin-top:18px;" class="pill-list">
                <div class="pill">三档难度</div>
                <div class="pill">悔棋 / 重开</div>
                <div class="pill">注册累计积分</div>
                <div class="pill">Top 30 排行榜</div>
              </div>
            </div>

            <div class="content-grid">
              <div class="main-stack">
                <div class="card status-card">
                  <div>
                    <p class="card-title">当前状态</p>
                    <p class="card-strong">${escapeHtml(getStatusText())}</p>
                  </div>
                  <div class="card-meta" style="text-align:right;">
                    <div>执棋方：你使用白方</div>
                    <div>AI 难度：${difficultyLabels[state.difficulty]}</div>
                  </div>
                </div>

                ${
                  state.banner
                    ? `<div class="banner ${bannerTone}">${escapeHtml(state.banner.text)}</div>`
                    : ""
                }

                <div class="board-shell" data-theme="${state.boardTheme}">
                  <div class="board">${renderBoard()}</div>
                  ${state.victoryEffectActive ? renderVictoryEffect() : ""}
                </div>

                <div class="control-grid">
                  <div class="card">
                    <p class="card-title">机器人难度</p>
                    <div class="difficulty-list" style="margin-top:14px;">
                      ${Object.entries(difficultyLabels)
                        .map(
                          ([key, label]) => `
                            <button
                              class="difficulty-pill ${state.difficulty === key ? "active" : ""}"
                              data-action="set-difficulty"
                              data-difficulty="${key}"
                            >
                              ${label}
                            </button>
                          `,
                        )
                        .join("")}
                    </div>
                    <div style="margin-top:18px;padding-top:18px;border-top:1px solid rgba(255,255,255,0.08);">
                      <p class="card-title">棋盘主题</p>
                      <div class="difficulty-list" style="margin-top:14px;">
                        ${Object.entries(boardThemeLabels)
                          .map(
                            ([key, label]) => `
                              <button
                                class="difficulty-pill ${state.boardTheme === key ? "active" : ""}"
                                data-action="set-board-theme"
                                data-theme="${key}"
                              >
                                ${label}
                              </button>
                            `,
                          )
                          .join("")}
                      </div>
                    </div>
                  </div>

                  <div class="actions">
                    <button class="secondary-button" data-action="undo" ${state.snapshots.length <= 1 || state.isBotThinking || state.scorePending ? "disabled" : ""}>悔棋</button>
                    <button class="primary-button" data-action="restart">重开</button>
                  </div>
                </div>
              </div>

              <aside class="side-stack">
                <div class="card">
                  <p class="card-title">局面信息</p>
                  <div class="stat-number">${movePairs.length}</div>
                  <p class="card-meta">已完成回合数</p>
                  <p class="card-meta" style="text-align:right;">
                    ${state.isBotThinking ? "机器人思考中" : "等待你的落子"}<br />
                    ${state.scorePending ? "积分写入中" : "局面实时同步"}
                  </p>
                </div>

                <div class="card">
                  <p class="card-title">着法记录</p>
                  <p class="card-meta">最近对局回合会实时展示在这里。</p>
                  <div class="list-card">${renderMoveList()}</div>
                </div>
              </aside>
            </div>
          </div>

          <div class="right-stack">
            ${renderAuthPanel()}
            <section class="card">
              <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;">
                <div>
                  <p class="card-title">排行榜</p>
                  <h2 class="hero-title" style="font-size:32px;margin-top:12px;">Top 30 冠军榜</h2>
                </div>
                <p class="card-meta" style="text-align:right;">仅展示积分 ≥ 10 的用户</p>
              </div>
              <div class="list-card" style="margin-top:18px;">
                ${
                  state.leaderboard.length
                    ? `<div class="leaderboard-head"><span>排名</span><span>昵称</span><span>IP 地址</span><span style="text-align:right;">积分</span></div>${renderLeaderboard()}`
                    : renderLeaderboard()
                }
              </div>
            </section>
          </div>
        </div>
      </section>
    </main>
  `;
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

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers:
      options.body && !options.headers?.["Content-Type"]
        ? { "Content-Type": "application/json", ...(options.headers || {}) }
        : options.headers || {},
    ...options,
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.message || "请求失败。");
  }

  return payload;
}

async function refreshLeaderboard() {
  const payload = await fetchJson("/api/leaderboard");
  state.leaderboard = payload.leaderboard || [];
}

async function refreshSession() {
  const payload = await fetchJson("/api/session");
  state.user = payload.user || null;
}

async function handleGameOver() {
  const playerWon = state.game.isCheckmate() && state.game.turn() === "b";

  if (playerWon) {
    triggerVictoryEffect();

    if (!state.user) {
      state.banner = {
        tone: "success",
        text: "你赢了！注册或登录后即可累计积分，并在 10 分后进入排行榜。",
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
      const payload = await fetchJson("/api/game/win", {
        method: "POST",
      });
      state.user = payload.user || state.user;
      state.leaderboard = payload.leaderboard || state.leaderboard;
      const gap = Math.max(0, 10 - state.user.score);
      state.banner = {
        tone: "success",
        text:
          gap === 0
            ? "胜利！积分 +1，你已具备上榜资格。"
            : `胜利！积分 +1，距离排行榜还差 ${gap} 分。`,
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

  clearVictoryEffect();

  if (state.game.isCheckmate()) {
    state.banner = {
      tone: "error",
      text: "本局结束：机器人获胜。试试悔棋或切换难度重开。",
    };
  } else {
    state.banner = {
      tone: "info",
      text: "本局和棋。你可以悔棋继续，也可以直接重开新局。",
    };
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
      state.legalTargets = state.game
        .moves({ square, verbose: true })
        .map((move) => move.to);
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
    state.legalTargets = state.game
      .moves({ square, verbose: true })
      .map((move) => move.to);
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
  clearVictoryEffect();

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
    text: "已悔棋，你可以重新组织这波攻势。",
  };
  render();
}

function handleRestart() {
  clearTimer();
  state.isBotThinking = false;
  clearVictoryEffect();
  state.game = new Chess();
  state.snapshots = [state.game.fen()];
  state.winReported = false;
  resetSelection();
  state.banner = {
    tone: "info",
    text: "新对局已开始，祝你这盘旗开得胜。",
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
    state.leaderboard = payload.leaderboard || [];
    state.authForm.password = "";
    state.banner = {
      tone: "success",
      text:
        state.authMode === "register"
          ? "注册成功，胜利积分将从当前账号开始累计。"
          : `欢迎回来，${state.user.nickname}。`,
    };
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
    await fetchJson("/api/auth/logout", {
      method: "POST",
    });
    state.user = null;
    state.banner = {
      tone: "info",
      text: "你已退出登录，当前仍可继续进行游客对局。",
    };
    await refreshLeaderboard();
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

root.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");

  if (!target) {
    return;
  }

  const { action, square, difficulty, mode, theme } = target.dataset;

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

  if (action === "set-difficulty" && difficulty) {
    state.difficulty = difficulty;
    state.banner = {
      tone: "info",
      text: `难度已切换为 ${difficultyLabels[difficulty]}，新的机器人策略即刻生效。`,
    };
    render();
    return;
  }

  if (action === "set-board-theme" && theme) {
    state.boardTheme = theme;
    state.banner = {
      tone: "info",
      text: `棋盘主题已切换为 ${boardThemeLabels[theme]}。`,
    };
    render();
    return;
  }

  if (action === "set-auth-mode" && mode) {
    state.authMode = mode;
    render();
    return;
  }

  if (action === "logout") {
    void handleLogout();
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

async function bootstrap() {
  try {
    await Promise.all([refreshSession(), refreshLeaderboard()]);
  } catch {
    state.banner = {
      tone: "error",
      text: "初始化数据失败，但你仍可刷新后继续体验。",
    };
  }

  render();
}

bootstrap();
