/* ========================================
   Chess UI — Interactive Board Controller
   ======================================== */

const ChessUI = (() => {

    let game = null;
    let selectedSquare = null;
    let legalMoves = [];
    let lastMove = null;
    let boardFlipped = false;
    let aiThinking = false;
    let pendingPromotion = null;

    // DOM references
    const boardEl = document.getElementById('chess-board');
    const rankLabelsEl = document.getElementById('rank-labels');
    const fileLabelsEl = document.getElementById('file-labels');
    const movesListEl = document.getElementById('moves-list');
    const statusTextEl = document.getElementById('status-text');
    const gameStatusEl = document.getElementById('game-status');
    const whiteCapturesEl = document.getElementById('white-captures');
    const blackCapturesEl = document.getElementById('black-captures');
    const dotWhiteEl = document.getElementById('dot-white');
    const dotBlackEl = document.getElementById('dot-black');
    const statusWhiteEl = document.getElementById('status-white');
    const statusBlackEl = document.getElementById('status-black');
    const infoMovesEl = document.getElementById('info-moves');
    const infoStatusEl = document.getElementById('info-status');
    const promoModal = document.getElementById('promotion-modal');
    const promoChoicesEl = document.getElementById('promotion-choices');

    function init() {
        game = Chess.createGame();
        selectedSquare = null;
        legalMoves = [];
        lastMove = null;
        aiThinking = false;
        pendingPromotion = null;

        renderBoard();
        renderLabels();
        renderMoveHistory();
        updateStatus();
        updateCapturedPieces();

        // Button handlers
        document.getElementById('btn-new-game').addEventListener('click', newGame);
        document.getElementById('btn-flip-board').addEventListener('click', flipBoard);
    }

    function newGame() {
        game = Chess.createGame();
        selectedSquare = null;
        legalMoves = [];
        lastMove = null;
        aiThinking = false;
        pendingPromotion = null;

        renderBoard();
        renderLabels();
        renderMoveHistory();
        updateStatus();
        updateCapturedPieces();
    }

    function flipBoard() {
        boardFlipped = !boardFlipped;
        renderBoard();
        renderLabels();
    }

    // --- Board Rendering ---
    function renderBoard() {
        boardEl.innerHTML = '';

        for (let displayRow = 0; displayRow < 8; displayRow++) {
            for (let displayCol = 0; displayCol < 8; displayCol++) {
                const row = boardFlipped ? 7 - displayRow : displayRow;
                const col = boardFlipped ? 7 - displayCol : displayCol;

                const sq = document.createElement('div');
                sq.className = 'square';
                sq.dataset.row = row;
                sq.dataset.col = col;

                // Light/dark
                const isLight = (row + col) % 2 === 0;
                sq.classList.add(isLight ? 'light' : 'dark');

                // Last move highlight
                if (lastMove) {
                    if ((row === lastMove.from[0] && col === lastMove.from[1]) ||
                        (row === lastMove.to[0] && col === lastMove.to[1])) {
                        sq.classList.add('last-move');
                    }
                }

                // Check highlight
                if (Chess.isInCheck(game.board, game.turn)) {
                    const kingPos = Chess.findKing(game.board, game.turn);
                    if (kingPos && row === kingPos[0] && col === kingPos[1]) {
                        sq.classList.add('check');
                    }
                }

                // Selected
                if (selectedSquare && selectedSquare[0] === row && selectedSquare[1] === col) {
                    sq.classList.add('selected');
                }

                // Legal move indicators
                const isLegalTarget = legalMoves.some(m => m.to[0] === row && m.to[1] === col);
                if (isLegalTarget) {
                    const targetPiece = game.board[row][col];
                    if (targetPiece) {
                        sq.classList.add('legal-capture');
                    } else {
                        // Check for en passant
                        const isEP = legalMoves.some(m => m.to[0] === row && m.to[1] === col && m.enPassant);
                        sq.classList.add(isEP ? 'legal-capture' : 'legal-move');
                    }
                }

                // Piece
                const piece = game.board[row][col];
                if (piece) {
                    const pieceEl = document.createElement('span');
                    pieceEl.className = `piece ${piece.color === Chess.WHITE ? 'white-piece' : 'black-piece'}`;
                    const key = piece.color + piece.type;
                    pieceEl.textContent = Chess.PIECE_UNICODE[key] || '?';
                    sq.appendChild(pieceEl);
                }

                sq.addEventListener('click', () => onSquareClick(row, col));
                boardEl.appendChild(sq);
            }
        }
    }

    function renderLabels() {
        rankLabelsEl.innerHTML = '';
        fileLabelsEl.innerHTML = '';

        for (let i = 0; i < 8; i++) {
            const rankIdx = boardFlipped ? 7 - i : i;
            const rankLabel = document.createElement('div');
            rankLabel.className = 'label';
            rankLabel.textContent = Chess.RANKS[rankIdx];
            rankLabelsEl.appendChild(rankLabel);

            const fileIdx = boardFlipped ? 7 - i : i;
            const fileLabel = document.createElement('div');
            fileLabel.className = 'label';
            fileLabel.textContent = Chess.FILES[fileIdx];
            fileLabelsEl.appendChild(fileLabel);
        }
    }

    // --- Interaction ---
    function onSquareClick(row, col) {
        if (game.isGameOver || aiThinking) return;
        if (game.turn !== Chess.WHITE) return; // Player is always white

        const piece = game.board[row][col];

        // If we have a selected piece
        if (selectedSquare) {
            // Check if clicking a legal move target
            const move = legalMoves.find(m => m.to[0] === row && m.to[1] === col);
            if (move) {
                // Check for promotion (there might be multiple promotion moves)
                const promoMoves = legalMoves.filter(m => m.to[0] === row && m.to[1] === col && m.promotion);
                if (promoMoves.length > 0) {
                    showPromotionModal(promoMoves);
                    return;
                }
                executeMove(move);
                return;
            }

            // If clicking own piece, reselect
            if (piece && piece.color === game.turn) {
                selectSquare(row, col);
                return;
            }

            // Deselect
            clearSelection();
            renderBoard();
            return;
        }

        // Select a piece
        if (piece && piece.color === game.turn) {
            selectSquare(row, col);
        }
    }

    function selectSquare(row, col) {
        selectedSquare = [row, col];
        legalMoves = Chess.getLegalMovesForSquare(game, row, col);
        renderBoard();
    }

    function clearSelection() {
        selectedSquare = null;
        legalMoves = [];
    }

    function executeMove(move) {
        const record = Chess.makeMove(game, move);
        lastMove = { from: move.from, to: move.to };
        clearSelection();
        renderBoard();
        renderMoveHistory();
        updateStatus();
        updateCapturedPieces();

        // AI's turn
        if (!game.isGameOver && game.turn === Chess.BLACK) {
            aiThinking = true;
            updateStatus();
            setTimeout(() => {
                const aiMove = ChessAI.getBestMove(game);
                if (aiMove) {
                    const aiRecord = Chess.makeMove(game, aiMove);
                    lastMove = { from: aiMove.from, to: aiMove.to };
                    renderBoard();
                    renderMoveHistory();
                    updateCapturedPieces();
                }
                aiThinking = false;
                updateStatus();
            }, 300);
        }
    }

    // --- Promotion Modal ---
    function showPromotionModal(promoMoves) {
        pendingPromotion = promoMoves;
        promoChoicesEl.innerHTML = '';

        const pieces = [
            { type: Chess.QUEEN, unicode: Chess.PIECE_UNICODE.wq },
            { type: Chess.ROOK, unicode: Chess.PIECE_UNICODE.wr },
            { type: Chess.BISHOP, unicode: Chess.PIECE_UNICODE.wb },
            { type: Chess.KNIGHT, unicode: Chess.PIECE_UNICODE.wn }
        ];

        for (const p of pieces) {
            const btn = document.createElement('div');
            btn.className = 'promotion-choice';
            btn.textContent = p.unicode;
            btn.addEventListener('click', () => {
                const move = promoMoves.find(m => m.promotion === p.type);
                promoModal.style.display = 'none';
                pendingPromotion = null;
                if (move) executeMove(move);
            });
            promoChoicesEl.appendChild(btn);
        }

        promoModal.style.display = 'flex';
    }

    // --- Status Updates ---
    function updateStatus() {
        // Turn dots
        dotWhiteEl.classList.toggle('active', game.turn === Chess.WHITE && !game.isGameOver);
        dotBlackEl.classList.toggle('active', game.turn === Chess.BLACK && !game.isGameOver);

        // Player status text
        statusWhiteEl.textContent = game.turn === Chess.WHITE && !game.isGameOver ?
            (aiThinking ? 'Waiting...' : 'Your turn') : '';
        statusBlackEl.textContent = game.turn === Chess.BLACK && !game.isGameOver ?
            (aiThinking ? 'Thinking...' : '') : '';

        // Game status bar
        gameStatusEl.classList.remove('in-check', 'game-over');

        if (game.isGameOver) {
            gameStatusEl.classList.add('game-over');
            if (game.result === 'white') {
                statusTextEl.textContent = '🎉 Checkmate — You win!';
                infoStatusEl.textContent = 'White Wins';
            } else if (game.result === 'black') {
                statusTextEl.textContent = '💀 Checkmate — AI wins!';
                infoStatusEl.textContent = 'Black Wins';
            } else {
                statusTextEl.textContent = '🤝 Draw';
                infoStatusEl.textContent = 'Draw';
            }
        } else if (aiThinking) {
            statusTextEl.textContent = '🤔 AI is thinking...';
        } else if (Chess.isInCheck(game.board, game.turn)) {
            gameStatusEl.classList.add('in-check');
            statusTextEl.textContent = '⚠️ Check! — White to move';
        } else {
            statusTextEl.textContent = game.turn === Chess.WHITE ?
                'Your turn — White to move' : 'AI is moving...';
        }

        // Info panel
        infoMovesEl.textContent = game.moveHistory.length;
        if (!game.isGameOver) {
            infoStatusEl.textContent = Chess.isInCheck(game.board, game.turn) ? 'In Check' : 'In Progress';
        }
    }

    // --- Move History ---
    function renderMoveHistory() {
        const history = game.moveHistory;
        if (history.length === 0) {
            movesListEl.innerHTML = '<div class="moves-placeholder">No moves yet</div>';
            return;
        }

        movesListEl.innerHTML = '';
        for (let i = 0; i < history.length; i += 2) {
            const moveNum = Math.floor(i / 2) + 1;
            const row = document.createElement('div');
            row.className = 'move-row';

            const numEl = document.createElement('span');
            numEl.className = 'move-number';
            numEl.textContent = moveNum + '.';
            row.appendChild(numEl);

            const whiteEl = document.createElement('span');
            whiteEl.className = 'move-white';
            whiteEl.textContent = history[i].notation;
            if (i === history.length - 1) whiteEl.classList.add('move-latest');
            row.appendChild(whiteEl);

            if (i + 1 < history.length) {
                const blackEl = document.createElement('span');
                blackEl.className = 'move-black';
                blackEl.textContent = history[i + 1].notation;
                if (i + 1 === history.length - 1) blackEl.classList.add('move-latest');
                row.appendChild(blackEl);
            }

            movesListEl.appendChild(row);
        }

        // Scroll to bottom
        movesListEl.scrollTop = movesListEl.scrollHeight;
    }

    // --- Captured Pieces ---
    function updateCapturedPieces() {
        whiteCapturesEl.innerHTML = '';
        blackCapturesEl.innerHTML = '';

        // Sort by value
        const sortByValue = (a, b) => (Chess.PIECE_VALUES[b.type] || 0) - (Chess.PIECE_VALUES[a.type] || 0);

        const whiteCaps = [...game.capturedPieces.w].sort(sortByValue);
        const blackCaps = [...game.capturedPieces.b].sort(sortByValue);

        for (const p of whiteCaps) {
            const span = document.createElement('span');
            span.className = 'captured-piece';
            span.textContent = Chess.PIECE_UNICODE[p.color + p.type];
            whiteCapturesEl.appendChild(span);
        }

        for (const p of blackCaps) {
            const span = document.createElement('span');
            span.className = 'captured-piece';
            span.textContent = Chess.PIECE_UNICODE[p.color + p.type];
            blackCapturesEl.appendChild(span);
        }
    }

    // --- Startup ---
    document.addEventListener('DOMContentLoaded', init);

    return { newGame, flipBoard };
})();
