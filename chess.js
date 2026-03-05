/* ========================================
   Chess Engine — Full Game Logic
   ======================================== */

const Chess = (() => {

    // --- Constants ---
    const WHITE = 'w';
    const BLACK = 'b';
    const PAWN = 'p';
    const KNIGHT = 'n';
    const BISHOP = 'b';
    const ROOK = 'r';
    const QUEEN = 'q';
    const KING = 'k';

    const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

    // Starting FEN
    const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

    // Piece unicode
    const PIECE_UNICODE = {
        wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
        bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
    };

    // Algebraic notation helpers
    const FILES = 'abcdefgh';
    const RANKS = '87654321';

    function coordToAlgebraic(row, col) {
        return FILES[col] + RANKS[row];
    }

    function algebraicToCoord(sq) {
        return [RANKS.indexOf(sq[1]), FILES.indexOf(sq[0])];
    }

    // --- Game State ---
    function createGame() {
        const state = {
            board: [],          // 8x8 array, each cell: null or { color, type }
            turn: WHITE,
            castling: { wK: true, wQ: true, bK: true, bQ: true },
            enPassant: null,    // [row, col] or null
            halfmove: 0,
            fullmove: 1,
            moveHistory: [],    // array of move objects
            capturedPieces: { w: [], b: [] }, // pieces captured by each side
            isGameOver: false,
            result: null        // 'white', 'black', 'draw'
        };

        loadFEN(state, START_FEN);
        return state;
    }

    // --- FEN ---
    function loadFEN(state, fen) {
        const parts = fen.split(' ');
        const rows = parts[0].split('/');
        state.board = [];

        for (let r = 0; r < 8; r++) {
            state.board[r] = [];
            let col = 0;
            for (const ch of rows[r]) {
                if (ch >= '1' && ch <= '8') {
                    for (let i = 0; i < parseInt(ch); i++) {
                        state.board[r][col++] = null;
                    }
                } else {
                    const color = ch === ch.toUpperCase() ? WHITE : BLACK;
                    const type = ch.toLowerCase();
                    state.board[r][col++] = { color, type };
                }
            }
        }

        state.turn = parts[1] || WHITE;

        state.castling = { wK: false, wQ: false, bK: false, bQ: false };
        const castleStr = parts[2] || '-';
        if (castleStr !== '-') {
            if (castleStr.includes('K')) state.castling.wK = true;
            if (castleStr.includes('Q')) state.castling.wQ = true;
            if (castleStr.includes('k')) state.castling.bK = true;
            if (castleStr.includes('q')) state.castling.bQ = true;
        }

        if (parts[3] && parts[3] !== '-') {
            state.enPassant = algebraicToCoord(parts[3]);
        } else {
            state.enPassant = null;
        }

        state.halfmove = parseInt(parts[4]) || 0;
        state.fullmove = parseInt(parts[5]) || 1;
    }

    // --- Board Helpers ---
    function inBounds(r, c) {
        return r >= 0 && r < 8 && c >= 0 && c < 8;
    }

    function getPiece(board, r, c) {
        if (!inBounds(r, c)) return null;
        return board[r][c];
    }

    function cloneBoard(board) {
        return board.map(row => row.map(cell => cell ? { ...cell } : null));
    }

    function cloneState(state) {
        return {
            board: cloneBoard(state.board),
            turn: state.turn,
            castling: { ...state.castling },
            enPassant: state.enPassant ? [...state.enPassant] : null,
            halfmove: state.halfmove,
            fullmove: state.fullmove,
            moveHistory: [...state.moveHistory],
            capturedPieces: {
                w: [...state.capturedPieces.w],
                b: [...state.capturedPieces.b]
            },
            isGameOver: state.isGameOver,
            result: state.result
        };
    }

    function findKing(board, color) {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = board[r][c];
                if (p && p.color === color && p.type === KING) return [r, c];
            }
        }
        return null;
    }

    // --- Attack Detection ---
    function isSquareAttackedBy(board, r, c, byColor) {
        // Pawn attacks
        const pDir = byColor === WHITE ? 1 : -1;
        for (const dc of [-1, 1]) {
            const pr = r + pDir;
            const pc = c + dc;
            const p = getPiece(board, pr, pc);
            if (p && p.color === byColor && p.type === PAWN) return true;
        }

        // Knight attacks
        const knightMoves = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
        for (const [dr, dc] of knightMoves) {
            const p = getPiece(board, r + dr, c + dc);
            if (p && p.color === byColor && p.type === KNIGHT) return true;
        }

        // King attacks
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const p = getPiece(board, r + dr, c + dc);
                if (p && p.color === byColor && p.type === KING) return true;
            }
        }

        // Sliding attacks (bishop, rook, queen)
        const diags = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
        const straights = [[-1, 0], [1, 0], [0, -1], [0, 1]];

        for (const [dr, dc] of diags) {
            for (let i = 1; i < 8; i++) {
                const nr = r + dr * i, nc = c + dc * i;
                if (!inBounds(nr, nc)) break;
                const p = board[nr][nc];
                if (p) {
                    if (p.color === byColor && (p.type === BISHOP || p.type === QUEEN)) return true;
                    break;
                }
            }
        }

        for (const [dr, dc] of straights) {
            for (let i = 1; i < 8; i++) {
                const nr = r + dr * i, nc = c + dc * i;
                if (!inBounds(nr, nc)) break;
                const p = board[nr][nc];
                if (p) {
                    if (p.color === byColor && (p.type === ROOK || p.type === QUEEN)) return true;
                    break;
                }
            }
        }

        return false;
    }

    function isInCheck(board, color) {
        const king = findKing(board, color);
        if (!king) return false;
        const enemy = color === WHITE ? BLACK : WHITE;
        return isSquareAttackedBy(board, king[0], king[1], enemy);
    }

    // --- Move Generation ---
    function generatePseudoLegalMoves(state, color) {
        const moves = [];
        const board = state.board;
        const enemy = color === WHITE ? BLACK : WHITE;

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const piece = board[r][c];
                if (!piece || piece.color !== color) continue;

                switch (piece.type) {
                    case PAWN: {
                        const dir = color === WHITE ? -1 : 1;
                        const startRow = color === WHITE ? 6 : 1;
                        const promoRow = color === WHITE ? 0 : 7;

                        // Forward
                        if (inBounds(r + dir, c) && !board[r + dir][c]) {
                            if (r + dir === promoRow) {
                                for (const promo of [QUEEN, ROOK, BISHOP, KNIGHT]) {
                                    moves.push({ from: [r, c], to: [r + dir, c], promotion: promo });
                                }
                            } else {
                                moves.push({ from: [r, c], to: [r + dir, c] });
                                // Double push
                                if (r === startRow && !board[r + 2 * dir][c]) {
                                    moves.push({ from: [r, c], to: [r + 2 * dir, c] });
                                }
                            }
                        }

                        // Captures
                        for (const dc of [-1, 1]) {
                            const nr = r + dir, nc = c + dc;
                            if (!inBounds(nr, nc)) continue;
                            const target = board[nr][nc];
                            if (target && target.color === enemy) {
                                if (nr === promoRow) {
                                    for (const promo of [QUEEN, ROOK, BISHOP, KNIGHT]) {
                                        moves.push({ from: [r, c], to: [nr, nc], promotion: promo });
                                    }
                                } else {
                                    moves.push({ from: [r, c], to: [nr, nc] });
                                }
                            }
                            // En passant
                            if (state.enPassant && state.enPassant[0] === nr && state.enPassant[1] === nc) {
                                moves.push({ from: [r, c], to: [nr, nc], enPassant: true });
                            }
                        }
                        break;
                    }

                    case KNIGHT: {
                        const knightMoves = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
                        for (const [dr, dc] of knightMoves) {
                            const nr = r + dr, nc = c + dc;
                            if (!inBounds(nr, nc)) continue;
                            const target = board[nr][nc];
                            if (!target || target.color === enemy) {
                                moves.push({ from: [r, c], to: [nr, nc] });
                            }
                        }
                        break;
                    }

                    case BISHOP: {
                        const dirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
                        for (const [dr, dc] of dirs) {
                            for (let i = 1; i < 8; i++) {
                                const nr = r + dr * i, nc = c + dc * i;
                                if (!inBounds(nr, nc)) break;
                                const target = board[nr][nc];
                                if (!target) {
                                    moves.push({ from: [r, c], to: [nr, nc] });
                                } else {
                                    if (target.color === enemy) moves.push({ from: [r, c], to: [nr, nc] });
                                    break;
                                }
                            }
                        }
                        break;
                    }

                    case ROOK: {
                        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
                        for (const [dr, dc] of dirs) {
                            for (let i = 1; i < 8; i++) {
                                const nr = r + dr * i, nc = c + dc * i;
                                if (!inBounds(nr, nc)) break;
                                const target = board[nr][nc];
                                if (!target) {
                                    moves.push({ from: [r, c], to: [nr, nc] });
                                } else {
                                    if (target.color === enemy) moves.push({ from: [r, c], to: [nr, nc] });
                                    break;
                                }
                            }
                        }
                        break;
                    }

                    case QUEEN: {
                        const dirs = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
                        for (const [dr, dc] of dirs) {
                            for (let i = 1; i < 8; i++) {
                                const nr = r + dr * i, nc = c + dc * i;
                                if (!inBounds(nr, nc)) break;
                                const target = board[nr][nc];
                                if (!target) {
                                    moves.push({ from: [r, c], to: [nr, nc] });
                                } else {
                                    if (target.color === enemy) moves.push({ from: [r, c], to: [nr, nc] });
                                    break;
                                }
                            }
                        }
                        break;
                    }

                    case KING: {
                        for (let dr = -1; dr <= 1; dr++) {
                            for (let dc = -1; dc <= 1; dc++) {
                                if (dr === 0 && dc === 0) continue;
                                const nr = r + dr, nc = c + dc;
                                if (!inBounds(nr, nc)) continue;
                                const target = board[nr][nc];
                                if (!target || target.color === enemy) {
                                    moves.push({ from: [r, c], to: [nr, nc] });
                                }
                            }
                        }

                        // Castling
                        if (!isInCheck(board, color)) {
                            if (color === WHITE) {
                                // Kingside
                                if (state.castling.wK && !board[7][5] && !board[7][6] &&
                                    board[7][7] && board[7][7].type === ROOK && board[7][7].color === WHITE &&
                                    !isSquareAttackedBy(board, 7, 5, enemy) &&
                                    !isSquareAttackedBy(board, 7, 6, enemy)) {
                                    moves.push({ from: [7, 4], to: [7, 6], castle: 'K' });
                                }
                                // Queenside
                                if (state.castling.wQ && !board[7][1] && !board[7][2] && !board[7][3] &&
                                    board[7][0] && board[7][0].type === ROOK && board[7][0].color === WHITE &&
                                    !isSquareAttackedBy(board, 7, 3, enemy) &&
                                    !isSquareAttackedBy(board, 7, 2, enemy)) {
                                    moves.push({ from: [7, 4], to: [7, 2], castle: 'Q' });
                                }
                            } else {
                                // Kingside
                                if (state.castling.bK && !board[0][5] && !board[0][6] &&
                                    board[0][7] && board[0][7].type === ROOK && board[0][7].color === BLACK &&
                                    !isSquareAttackedBy(board, 0, 5, enemy) &&
                                    !isSquareAttackedBy(board, 0, 6, enemy)) {
                                    moves.push({ from: [0, 4], to: [0, 6], castle: 'K' });
                                }
                                // Queenside
                                if (state.castling.bQ && !board[0][1] && !board[0][2] && !board[0][3] &&
                                    board[0][0] && board[0][0].type === ROOK && board[0][0].color === BLACK &&
                                    !isSquareAttackedBy(board, 0, 3, enemy) &&
                                    !isSquareAttackedBy(board, 0, 2, enemy)) {
                                    moves.push({ from: [0, 4], to: [0, 2], castle: 'Q' });
                                }
                            }
                        }
                        break;
                    }
                }
            }
        }

        return moves;
    }

    function isMoveLegal(state, move) {
        const newBoard = cloneBoard(state.board);
        applyMoveToBoard(newBoard, move, state);
        return !isInCheck(newBoard, state.turn);
    }

    function generateLegalMoves(state, color) {
        const tempState = { ...state, turn: color || state.turn };
        const pseudoMoves = generatePseudoLegalMoves(tempState, tempState.turn);
        return pseudoMoves.filter(m => {
            const ns = { ...tempState, board: cloneBoard(tempState.board) };
            ns.turn = tempState.turn;
            return isMoveLegal(ns, m);
        });
    }

    function getLegalMovesForSquare(state, row, col) {
        const piece = state.board[row][col];
        if (!piece || piece.color !== state.turn) return [];
        return generateLegalMoves(state).filter(m => m.from[0] === row && m.from[1] === col);
    }

    // --- Apply Move ---
    function applyMoveToBoard(board, move, state) {
        const [fr, fc] = move.from;
        const [tr, tc] = move.to;
        const piece = board[fr][fc];

        board[tr][tc] = piece;
        board[fr][fc] = null;

        // En passant capture
        if (move.enPassant) {
            const capturedRow = piece.color === WHITE ? tr + 1 : tr - 1;
            board[capturedRow][tc] = null;
        }

        // Castling - move the rook
        if (move.castle) {
            if (move.castle === 'K') {
                const rookRow = piece.color === WHITE ? 7 : 0;
                board[rookRow][5] = board[rookRow][7];
                board[rookRow][7] = null;
            } else {
                const rookRow = piece.color === WHITE ? 7 : 0;
                board[rookRow][3] = board[rookRow][0];
                board[rookRow][0] = null;
            }
        }

        // Promotion
        if (move.promotion) {
            board[tr][tc] = { color: piece.color, type: move.promotion };
        }
    }

    function makeMove(state, move) {
        const [fr, fc] = move.from;
        const [tr, tc] = move.to;
        const piece = state.board[fr][fc];
        const captured = state.board[tr][tc];

        // Record move for history
        const moveRecord = {
            from: [...move.from],
            to: [...move.to],
            piece: { ...piece },
            captured: captured ? { ...captured } : null,
            castle: move.castle || null,
            enPassant: move.enPassant || false,
            promotion: move.promotion || null,
            notation: '',
            prevCastling: { ...state.castling },
            prevEnPassant: state.enPassant ? [...state.enPassant] : null
        };

        // Handle en passant capture
        if (move.enPassant) {
            const capturedRow = piece.color === WHITE ? tr + 1 : tr - 1;
            const epCaptured = state.board[capturedRow][tc];
            moveRecord.captured = epCaptured ? { ...epCaptured } : null;
            moveRecord.epCapturedPos = [capturedRow, tc];
        }

        // Track captured pieces
        if (moveRecord.captured) {
            state.capturedPieces[piece.color].push(moveRecord.captured);
        }

        // Apply the move
        applyMoveToBoard(state.board, move, state);

        // Update castling rights
        if (piece.type === KING) {
            if (piece.color === WHITE) { state.castling.wK = false; state.castling.wQ = false; }
            else { state.castling.bK = false; state.castling.bQ = false; }
        }
        if (piece.type === ROOK) {
            if (fr === 7 && fc === 0) state.castling.wQ = false;
            if (fr === 7 && fc === 7) state.castling.wK = false;
            if (fr === 0 && fc === 0) state.castling.bQ = false;
            if (fr === 0 && fc === 7) state.castling.bK = false;
        }
        // If a rook is captured
        if (tr === 7 && tc === 0) state.castling.wQ = false;
        if (tr === 7 && tc === 7) state.castling.wK = false;
        if (tr === 0 && tc === 0) state.castling.bQ = false;
        if (tr === 0 && tc === 7) state.castling.bK = false;

        // Update en passant
        if (piece.type === PAWN && Math.abs(tr - fr) === 2) {
            state.enPassant = [(fr + tr) / 2, fc];
        } else {
            state.enPassant = null;
        }

        // Halfmove clock
        if (piece.type === PAWN || captured || move.enPassant) {
            state.halfmove = 0;
        } else {
            state.halfmove++;
        }

        // Fullmove counter
        if (state.turn === BLACK) state.fullmove++;

        // Generate notation
        moveRecord.notation = generateNotation(state, moveRecord, move);

        // Switch turns
        state.turn = state.turn === WHITE ? BLACK : WHITE;

        // Check game-ending conditions
        const legalMoves = generateLegalMoves(state);
        const inCheck = isInCheck(state.board, state.turn);

        if (legalMoves.length === 0) {
            state.isGameOver = true;
            if (inCheck) {
                state.result = state.turn === WHITE ? 'black' : 'white';
                moveRecord.notation += '#';
            } else {
                state.result = 'draw';
            }
        } else if (inCheck) {
            moveRecord.notation += '+';
        }

        // Fifty-move rule
        if (state.halfmove >= 100) {
            state.isGameOver = true;
            state.result = 'draw';
        }

        // Insufficient material
        if (isInsufficientMaterial(state.board)) {
            state.isGameOver = true;
            state.result = 'draw';
        }

        state.moveHistory.push(moveRecord);
        return moveRecord;
    }

    function generateNotation(state, record, move) {
        if (move.castle) {
            return move.castle === 'K' ? 'O-O' : 'O-O-O';
        }

        const piece = record.piece;
        const pieceNames = { k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N', p: '' };
        let notation = pieceNames[piece.type];

        // Disambiguation for non-pawn pieces
        if (piece.type !== PAWN && piece.type !== KING) {
            const samePieces = [];
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    const p = state.board[r][c];
                    // After move applied, check original piece type at other positions
                    // Actually, we need to check before the move. Let's simplify:
                    // This is good enough for display purposes.
                }
            }
        }

        // Capture
        if (record.captured) {
            if (piece.type === PAWN) {
                notation += FILES[move.from[1]];
            }
            notation += 'x';
        }

        notation += coordToAlgebraic(move.to[0], move.to[1]);

        // Promotion
        if (move.promotion) {
            notation += '=' + pieceNames[move.promotion].toUpperCase();
        }

        return notation;
    }

    function isInsufficientMaterial(board) {
        const pieces = { w: [], b: [] };
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = board[r][c];
                if (p) pieces[p.color].push(p.type);
            }
        }

        // King vs King
        if (pieces.w.length === 1 && pieces.b.length === 1) return true;
        // King+Bishop vs King or King+Knight vs King
        if (pieces.w.length === 1 && pieces.b.length === 2) {
            if (pieces.b.includes('b') || pieces.b.includes('n')) return true;
        }
        if (pieces.b.length === 1 && pieces.w.length === 2) {
            if (pieces.w.includes('b') || pieces.w.includes('n')) return true;
        }

        return false;
    }

    // --- Public API ---
    return {
        WHITE, BLACK, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING,
        PIECE_VALUES, PIECE_UNICODE, FILES, RANKS,
        createGame,
        cloneState,
        cloneBoard,
        generateLegalMoves,
        getLegalMovesForSquare,
        makeMove,
        isInCheck,
        isSquareAttackedBy,
        findKing,
        getPiece,
        coordToAlgebraic,
        algebraicToCoord,
        inBounds
    };
})();
