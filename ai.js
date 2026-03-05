/* ========================================
   Chess AI — Minimax with Alpha-Beta Pruning
   ======================================== */

const ChessAI = (() => {

    const SEARCH_DEPTH = 3;

    // Piece-Square Tables (from white's perspective; flip for black)
    const PST = {
        p: [
            [0, 0, 0, 0, 0, 0, 0, 0],
            [50, 50, 50, 50, 50, 50, 50, 50],
            [10, 10, 20, 30, 30, 20, 10, 10],
            [5, 5, 10, 25, 25, 10, 5, 5],
            [0, 0, 0, 20, 20, 0, 0, 0],
            [5, -5, -10, 0, 0, -10, -5, 5],
            [5, 10, 10, -20, -20, 10, 10, 5],
            [0, 0, 0, 0, 0, 0, 0, 0]
        ],
        n: [
            [-50, -40, -30, -30, -30, -30, -40, -50],
            [-40, -20, 0, 0, 0, 0, -20, -40],
            [-30, 0, 10, 15, 15, 10, 0, -30],
            [-30, 5, 15, 20, 20, 15, 5, -30],
            [-30, 0, 15, 20, 20, 15, 0, -30],
            [-30, 5, 10, 15, 15, 10, 5, -30],
            [-40, -20, 0, 5, 5, 0, -20, -40],
            [-50, -40, -30, -30, -30, -30, -40, -50]
        ],
        b: [
            [-20, -10, -10, -10, -10, -10, -10, -20],
            [-10, 0, 0, 0, 0, 0, 0, -10],
            [-10, 0, 10, 10, 10, 10, 0, -10],
            [-10, 5, 5, 10, 10, 5, 5, -10],
            [-10, 0, 5, 10, 10, 5, 0, -10],
            [-10, 10, 5, 10, 10, 5, 10, -10],
            [-10, 5, 0, 0, 0, 0, 5, -10],
            [-20, -10, -10, -10, -10, -10, -10, -20]
        ],
        r: [
            [0, 0, 0, 0, 0, 0, 0, 0],
            [5, 10, 10, 10, 10, 10, 10, 5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [0, 0, 0, 5, 5, 0, 0, 0]
        ],
        q: [
            [-20, -10, -10, -5, -5, -10, -10, -20],
            [-10, 0, 0, 0, 0, 0, 0, -10],
            [-10, 0, 5, 5, 5, 5, 0, -10],
            [-5, 0, 5, 5, 5, 5, 0, -5],
            [0, 0, 5, 5, 5, 5, 0, -5],
            [-10, 5, 5, 5, 5, 5, 0, -10],
            [-10, 0, 5, 0, 0, 0, 0, -10],
            [-20, -10, -10, -5, -5, -10, -10, -20]
        ],
        k: [
            [-30, -40, -40, -50, -50, -40, -40, -30],
            [-30, -40, -40, -50, -50, -40, -40, -30],
            [-30, -40, -40, -50, -50, -40, -40, -30],
            [-30, -40, -40, -50, -50, -40, -40, -30],
            [-20, -30, -30, -40, -40, -30, -30, -20],
            [-10, -20, -20, -20, -20, -20, -20, -10],
            [20, 20, 0, 0, 0, 0, 20, 20],
            [20, 30, 10, 0, 0, 10, 30, 20]
        ]
    };

    function evaluateBoard(state) {
        let score = 0;
        const board = state.board;

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const piece = board[r][c];
                if (!piece) continue;

                const value = Chess.PIECE_VALUES[piece.type] || 0;
                const pstRow = piece.color === Chess.WHITE ? r : 7 - r;
                const pstValue = PST[piece.type] ? PST[piece.type][pstRow][c] : 0;

                if (piece.color === Chess.WHITE) {
                    score += value + pstValue;
                } else {
                    score -= value + pstValue;
                }
            }
        }

        // Small bonus for mobility
        const whiteMoves = Chess.generateLegalMoves(state, Chess.WHITE).length;
        const blackMoves = Chess.generateLegalMoves(state, Chess.BLACK).length;
        score += (whiteMoves - blackMoves) * 5;

        return score;
    }

    function orderMoves(state, moves) {
        return moves.sort((a, b) => {
            let scoreA = 0, scoreB = 0;

            // Prioritize captures (MVV-LVA)
            if (state.board[a.to[0]][a.to[1]]) {
                const victim = Chess.PIECE_VALUES[state.board[a.to[0]][a.to[1]].type] || 0;
                const attacker = Chess.PIECE_VALUES[state.board[a.from[0]][a.from[1]].type] || 0;
                scoreA = victim * 10 - attacker;
            }
            if (state.board[b.to[0]][b.to[1]]) {
                const victim = Chess.PIECE_VALUES[state.board[b.to[0]][b.to[1]].type] || 0;
                const attacker = Chess.PIECE_VALUES[state.board[b.from[0]][b.from[1]].type] || 0;
                scoreB = victim * 10 - attacker;
            }

            // Promotions
            if (a.promotion) scoreA += 800;
            if (b.promotion) scoreB += 800;

            return scoreB - scoreA;
        });
    }

    function minimax(state, depth, alpha, beta, maximizing) {
        if (depth === 0 || state.isGameOver) {
            return evaluateBoard(state);
        }

        const color = maximizing ? Chess.WHITE : Chess.BLACK;
        let moves = Chess.generateLegalMoves(state, color);

        if (moves.length === 0) {
            if (Chess.isInCheck(state.board, color)) {
                // Checkmate — return large value favoring the side that delivered it
                return maximizing ? -100000 + (SEARCH_DEPTH - depth) : 100000 - (SEARCH_DEPTH - depth);
            }
            return 0; // Stalemate
        }

        moves = orderMoves(state, moves);

        if (maximizing) {
            let maxEval = -Infinity;
            for (const move of moves) {
                const newState = Chess.cloneState(state);
                newState.turn = color;
                Chess.makeMove(newState, move);
                const evalScore = minimax(newState, depth - 1, alpha, beta, false);
                maxEval = Math.max(maxEval, evalScore);
                alpha = Math.max(alpha, evalScore);
                if (beta <= alpha) break;
            }
            return maxEval;
        } else {
            let minEval = Infinity;
            for (const move of moves) {
                const newState = Chess.cloneState(state);
                newState.turn = color;
                Chess.makeMove(newState, move);
                const evalScore = minimax(newState, depth - 1, alpha, beta, true);
                minEval = Math.min(minEval, evalScore);
                beta = Math.min(beta, evalScore);
                if (beta <= alpha) break;
            }
            return minEval;
        }
    }

    function getBestMove(state) {
        const moves = Chess.generateLegalMoves(state, state.turn);
        if (moves.length === 0) return null;

        const isMaximizing = state.turn === Chess.WHITE;
        let bestMove = null;
        let bestScore = isMaximizing ? -Infinity : Infinity;

        const orderedMoves = orderMoves(state, moves);

        for (const move of orderedMoves) {
            const newState = Chess.cloneState(state);
            newState.turn = state.turn;
            Chess.makeMove(newState, move);
            const score = minimax(newState, SEARCH_DEPTH - 1, -Infinity, Infinity, !isMaximizing);

            if (isMaximizing ? score > bestScore : score < bestScore) {
                bestScore = score;
                bestMove = move;
            }
        }

        return bestMove;
    }

    return { getBestMove, evaluateBoard };
})();
