import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chess, type Move, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { io, type Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import confetti from 'canvas-confetti';
import { ArrowPathIcon, ClockIcon, XCircleIcon } from '@heroicons/react/24/outline';
import { TrophyIcon, UserCircleIcon } from '@heroicons/react/24/solid';
import { thinkingDialogues } from '../constants';
import { useBoardWidth } from '../hooks/useBoardWidth';

type Color = 'white' | 'black';
type Role = 'creator' | 'joiner';
type GameResult = { winner: Color | null; reason: string };

type Props = {
  roomCode: string;
  playerName: string;
  role: Role;
  roomName: string;
  timerMinutes: number;
};

const REDIRECT_DELAY_MS = 15000;
const LOW_TIME_SECONDS = 30;
const LIGHT_SQUARE = '#ecdcb8';
const DARK_SQUARE = '#a77b55';
const PIECE_ICONS: Record<string, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };

const formatTime = (secs: number) =>
  `${Math.floor(secs / 60).toString().padStart(2, '0')}:${(secs % 60).toString().padStart(2, '0')}`;

const capitalize = (color: Color) => (color === 'white' ? 'White' : 'Black');

function gameEnd(game: Chess): GameResult | null {
  if (game.isCheckmate()) return { winner: game.turn() === 'w' ? 'black' : 'white', reason: 'Checkmate' };
  if (game.isStalemate()) return { winner: null, reason: 'Stalemate' };
  if (game.isInsufficientMaterial()) return { winner: null, reason: 'Insufficient material' };
  if (game.isThreefoldRepetition()) return { winner: null, reason: 'Threefold repetition' };
  if (game.isDraw()) return { winner: null, reason: 'Fifty-move rule' };
  return null;
}

function pairMoves(moves: string[]) {
  const rows: { number: number; white: string; black?: string }[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({ number: i / 2 + 1, white: moves[i], black: moves[i + 1] });
  }
  return rows;
}

function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={`${className} animate-spin`} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
    </svg>
  );
}

function Captures({ pieces, className = '' }: { pieces: string[]; className?: string }) {
  return (
    <div className={`flex min-w-7 select-none flex-col items-center text-xl text-muted sm:min-w-10 sm:text-2xl ${className}`}>
      {pieces.map((piece, index) => (
        <span key={index}>{PIECE_ICONS[piece.toLowerCase()] ?? piece}</span>
      ))}
    </div>
  );
}

function Clock({ seconds, active }: { seconds: number; active: boolean }) {
  const low = seconds <= LOW_TIME_SECONDS;
  return (
    <span
      className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-sm font-semibold tabular-nums ${
        active ? 'border-brand/60 bg-ink-800' : 'border-transparent'
      } ${low ? 'text-danger' : active ? 'text-paper' : 'text-muted'}`}
    >
      <ClockIcon className="h-5 w-5 text-brand" />
      {formatTime(seconds)}
    </span>
  );
}

function TurnDot({ label }: { label: string }) {
  return (
    <span
      className="h-3 w-3 animate-pulse rounded-full bg-accent ring-2 ring-accent/40"
      title={label}
    />
  );
}

function ThinkingBubble({ text, side }: { text: string; side: 'left' | 'right' }) {
  const arrow =
    side === 'left'
      ? 'border-y-[6px] border-l-[10px] border-y-transparent border-l-ink-700'
      : 'border-y-[6px] border-r-[10px] border-y-transparent border-r-ink-700';
  const bubble = (
    <span className="min-w-[100px] max-w-[125px] break-words rounded-xl border border-ink-600 bg-ink-800 px-3 py-1 text-center text-[11px] font-medium normal-case tracking-normal text-paper shadow">
      {text}
    </span>
  );
  return (
    <div
      className={`absolute top-1/2 z-20 hidden -translate-y-1/2 animate-fade-in items-center lg:flex ${
        side === 'left' ? 'left-[-145px]' : 'right-[-145px]'
      }`}
    >
      {side === 'right' && <span className={`h-0 w-0 ${arrow}`} />}
      {bubble}
      {side === 'left' && <span className={`h-0 w-0 ${arrow}`} />}
    </div>
  );
}

export default function ChessBoard({ roomCode, playerName, role, roomName, timerMinutes }: Props) {
  const navigate = useNavigate();
  const boardWidth = useBoardWidth();

  const playerColor: Color = role === 'creator' ? 'white' : 'black';
  const startSeconds = timerMinutes * 60;

  const gameRef = useRef(new Chess());
  const socketRef = useRef<Socket | null>(null);
  const gameOverRef = useRef(false);

  const [fen, setFen] = useState(() => gameRef.current.fen());
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [whiteCaptures, setWhiteCaptures] = useState<string[]>([]);
  const [blackCaptures, setBlackCaptures] = useState<string[]>([]);
  const [whiteTime, setWhiteTime] = useState(startSeconds);
  const [blackTime, setBlackTime] = useState(startSeconds);
  const [myName, setMyName] = useState(playerName);
  const [opponentName, setOpponentName] = useState('Opponent');
  const [opponentConnected, setOpponentConnected] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [roomEnded, setRoomEnded] = useState(false);
  const [isEndingRoom, setIsEndingRoom] = useState(false);
  const [dialogue, setDialogue] = useState('');

  const turn: Color = fen.split(' ')[1] === 'w' ? 'white' : 'black';
  const gameActive = opponentConnected && !gameResult && !roomEnded;
  const nameFor = (color: Color) => (color === playerColor ? myName : opponentName);

  const finishGame = useCallback((winner: Color | null, reason: string) => {
    if (gameOverRef.current) return false;
    gameOverRef.current = true;
    setGameResult({ winner, reason });
    return true;
  }, []);

  const syncBoard = useCallback((game: Chess, move: Move) => {
    setFen(game.fen());
    setMoveHistory(game.history());
    if (move.captured) {
      const addCapture = move.color === 'w' ? setWhiteCaptures : setBlackCaptures;
      addCapture((captures) => [...captures, move.captured!]);
    }
  }, []);

  const resetGame = useCallback(() => {
    const fresh = new Chess();
    gameRef.current = fresh;
    gameOverRef.current = false;
    setFen(fresh.fen());
    setMoveHistory([]);
    setWhiteCaptures([]);
    setBlackCaptures([]);
    setWhiteTime(startSeconds);
    setBlackTime(startSeconds);
    setGameResult(null);
  }, [startSeconds]);

  const concludeGame = useCallback(
    (end: GameResult, announce = true) => {
      if (!finishGame(end.winner, end.reason)) return false;
      if (!announce) return true;
      if (!end.winner) {
        toast(`Draw: ${end.reason}`, { icon: '🤝' });
      } else if (end.winner === playerColor) {
        toast.success('You win! Checkmate!', { icon: '🏆' });
        confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
      } else {
        toast('You lose! Checkmate!', { icon: '♟️' });
      }
      return true;
    },
    [finishGame, playerColor]
  );

  useEffect(() => {
    const name = nameFor(turn) || capitalize(turn);
    const line = thinkingDialogues[Math.floor(Math.random() * thinkingDialogues.length)];
    setDialogue(line.replace('{player}', name));
  }, [fen, myName, opponentName, opponentConnected]);

  useEffect(() => {
    const socket = io();
    socketRef.current = socket;
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;

    socket.on('connect', () => {
      setConnecting(false);
      socket.emit('join', { room: roomCode, name: playerName, role });
      socket.emit('request-room-info', { room: roomCode });
    });
    socket.on('connect_error', () => setConnecting(true));
    socket.on('disconnect', () => setConnecting(true));

    socket.on('invalid-room', () => {
      toast.error('Invalid room code! Please check again.', { icon: '❌' });
      redirectTimer = setTimeout(() => navigate('/'), 2000);
    });

    socket.on('player-joined', ({ name }: { name: string }) => {
      setOpponentConnected(true);
      setOpponentName(name);
      if (role === 'creator') toast.success(`${name} joined the game!`, { icon: '⚔️' });
    });

    socket.on('room-creator', ({ name }: { name: string }) => {
      setOpponentConnected(true);
      setOpponentName(name);
      toast.success(`Connected with ${name}!`, { icon: '⚔️' });
    });

    socket.on('opponent-move', (move: Move) => {
      const game = gameRef.current;
      let result: Move;
      try {
        result = game.move(move);
      } catch {
        toast.error('Opponent made an invalid move.', { icon: '⚠️' });
        return;
      }
      syncBoard(game, result);
      const end = gameEnd(game);
      if (end) concludeGame(end);
    });

    socket.on('restart', () => {
      resetGame();
      toast('Game restarted', { icon: '🔄' });
    });

    socket.on('end-room', (data: { winner?: Color | null; reason?: string }) => {
      setRoomEnded(true);
      if (data?.reason) {
        if (finishGame(data.winner ?? null, data.reason)) toast.error(`Game ended: ${data.reason}`, { icon: '⚠️' });
        return;
      }
      gameOverRef.current = true;
      setGameResult({ winner: null, reason: 'Room ended by creator' });
      toast.error('Room ended by creator.', { icon: '⚠️' });
    });

    socket.on('room-info', ({ creatorName, joinerName }: { creatorName: string; joinerName: string }) => {
      const mine = role === 'creator' ? creatorName : joinerName;
      const theirs = role === 'creator' ? joinerName : creatorName;
      setMyName(mine || playerName);
      setOpponentName(theirs || 'Opponent');
    });

    return () => {
      clearTimeout(redirectTimer);
      socket.disconnect();
    };
  }, [roomCode, playerName, role, navigate, syncBoard, finishGame, resetGame, concludeGame]);

  useEffect(() => {
    if (!gameActive) return;
    const setTime = turn === 'white' ? setWhiteTime : setBlackTime;
    const interval = setInterval(() => setTime((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(interval);
  }, [gameActive, turn]);

  useEffect(() => {
    if (!gameActive) return;
    const remaining = turn === 'white' ? whiteTime : blackTime;
    if (remaining > 0) return;
    const winner: Color = turn === 'white' ? 'black' : 'white';
    if (finishGame(winner, 'Time out')) {
      toast.error(`Time up! ${capitalize(winner)} wins!`, { icon: '⌛' });
      socketRef.current?.emit('end-room', { room: roomCode, winner, reason: 'Time out' });
    }
  }, [gameActive, turn, whiteTime, blackTime, roomCode, finishGame]);

  useEffect(() => {
    if (!gameResult) return;
    const lost = gameResult.winner !== null && gameResult.winner !== playerColor;
    if (!lost && !roomEnded) return;
    const timer = setTimeout(() => navigate('/'), REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [gameResult, roomEnded, playerColor, navigate]);

  const isOwnPiece = ({ piece }: { piece: string }) => piece[0] === (playerColor === 'white' ? 'w' : 'b');
  const canMove = gameActive && turn === playerColor;

  const illegalMoveMessage = (source: string, target: string) => {
    const moves = gameRef.current.moves({ square: source as Square, verbose: true });
    if (moves.length === 0) return "This piece can't move anywhere.";
    if (!moves.some((move) => move.to === target)) return `This piece cannot move to ${target.toUpperCase()}.`;
    return 'Illegal move!';
  };

  const onDrop = (source: string, target: string) => {
    if (!gameActive) {
      toast.error('Game is not active.', { icon: '⌛' });
      return false;
    }
    if (turn !== playerColor) {
      toast.error("It's not your turn.", { icon: '🚫' });
      return false;
    }

    const legalMove = gameRef.current
      .moves({ square: source as Square, verbose: true })
      .find((move) => move.to === target);

    if (!legalMove) {
      toast.error(illegalMoveMessage(source, target), { icon: '⚠️', duration: 4000 });
      return false;
    }

    const game = gameRef.current;
    const move = game.move({ from: source, to: target, promotion: legalMove.promotion || 'q' });

    syncBoard(game, move);
    socketRef.current?.emit('move', { room: roomCode, move });

    const end = gameEnd(game);
    if (end && concludeGame(end) && end.winner) {
      socketRef.current?.emit('end-room', { room: roomCode, winner: end.winner, reason: end.reason });
    }
    return true;
  };

  const restartGame = () => {
    resetGame();
    socketRef.current?.emit('restart', { room: roomCode });
  };

  const endRoom = () => {
    if (role !== 'creator') return;
    setIsEndingRoom(true);
    setRoomEnded(true);
    socketRef.current?.emit('end-room', { room: roomCode });
    setTimeout(() => navigate('/'), 1000);
  };

  const showThinking = !connecting && opponentConnected && !gameResult;
  const whiteName = nameFor('white');
  const blackName = nameFor('black');

  return (
    <div className="relative flex w-full flex-col items-center gap-4">
      {connecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/80">
          <Spinner className="h-14 w-14 text-brand" />
        </div>
      )}

      <div className="flex w-full items-start justify-center gap-1 sm:gap-2">
        <Captures pieces={whiteCaptures} className="mt-24" />

        <div className="flex w-full flex-col items-center gap-4 text-xs uppercase tracking-wider text-muted">
          <div className="mx-auto mb-2 w-full max-w-md">
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="relative flex min-w-0 items-center gap-2">
                {showThinking && turn === 'white' && <ThinkingBubble text={dialogue} side="left" />}
                <UserCircleIcon className="h-7 w-7 shrink-0 text-brand" />
                <span className="truncate text-lg font-bold normal-case tracking-normal text-paper" title={whiteName}>
                  {whiteName}
                </span>
              </div>
              <span className="px-2 text-base font-extrabold text-muted">VS</span>
              <div className="relative flex min-w-0 items-center justify-end gap-2">
                {showThinking && turn === 'black' && <ThinkingBubble text={dialogue} side="right" />}
                <span className="truncate text-lg font-bold normal-case tracking-normal text-paper" title={blackName}>
                  {blackName}
                </span>
                <UserCircleIcon className="h-7 w-7 shrink-0 text-muted" />
              </div>
            </div>
            {showThinking && (
              <p className="mt-2 text-center text-[11px] normal-case tracking-normal text-muted lg:hidden">{dialogue}</p>
            )}
          </div>

          <div className="relative z-10 flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {turn === 'white' && gameActive && <TurnDot label="White's turn" />}
              <span className="h-5 w-5 rounded border-2 border-paper bg-paper" />
              <span className="text-base font-semibold normal-case tracking-normal text-paper">White</span>
              <Clock seconds={whiteTime} active={gameActive && turn === 'white'} />
            </div>

            <div
              className="order-last mx-auto flex max-w-full select-none items-center gap-2 rounded-lg border border-brand/40 bg-ink-800 px-4 py-1 text-base font-bold md:order-none md:mx-2 md:text-lg"
              title="Room/Game Name"
            >
              <TrophyIcon className="h-6 w-6 shrink-0 text-brand" />
              <span className="max-w-xs truncate normal-case tracking-normal text-paper">{roomName}</span>
            </div>

            <div className="flex items-center gap-2">
              <Clock seconds={blackTime} active={gameActive && turn === 'black'} />
              <span className="h-5 w-5 rounded border-2 border-ink-600 bg-ink-950" />
              <span className="text-base font-semibold normal-case tracking-normal text-paper">Black</span>
              {turn === 'black' && gameActive && <TurnDot label="Black's turn" />}
            </div>
          </div>

          {!opponentConnected && (
            <div className="relative z-10 flex animate-pulse items-center gap-2 text-xs font-bold normal-case tracking-normal text-brand">
              <Spinner />
              Waiting for opponent to join..
            </div>
          )}

          {gameResult && (
            <div className="mt-2 max-w-md rounded-lg border border-brand/40 bg-ink-800 p-3 text-center text-base font-bold normal-case tracking-normal text-brand">
              Game Over: {gameResult.reason}
              {gameResult.winner && (
                <>
                  {' '}
                  | Winner: <span className="text-accent">{nameFor(gameResult.winner)}</span>
                  <div className="mt-1 text-sm font-semibold text-paper">
                    {playerColor === gameResult.winner
                      ? '🎉 You Win! Congratulations!'
                      : '😞 You Lost. Better luck next time.'}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="overflow-hidden rounded-lg border border-ink-600 shadow-2xl">
            <Chessboard
              position={fen}
              onPieceDrop={onDrop}
              boardWidth={boardWidth}
              boardOrientation={playerColor}
              isDraggablePiece={isOwnPiece}
              arePiecesDraggable={canMove}
              customDarkSquareStyle={{ backgroundColor: DARK_SQUARE }}
              customLightSquareStyle={{ backgroundColor: LIGHT_SQUARE }}
            />
          </div>

          <div className="mt-2 flex w-full max-w-md gap-4 normal-case tracking-normal">
            <button
              onClick={restartGame}
              className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md bg-brand py-2 text-sm font-bold text-ink-950 shadow-lg transition hover:bg-brand-soft"
            >
              <ArrowPathIcon className="h-5 w-5" />
              Restart Game
            </button>
            {role === 'creator' && (
              <button
                onClick={endRoom}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md bg-danger py-2 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
              >
                <XCircleIcon className="h-5 w-5" />
                End Room
              </button>
            )}
          </div>

          {isEndingRoom && (
            <div className="flex animate-pulse items-center justify-center gap-2 text-xs normal-case tracking-normal text-muted">
              <Spinner />
              Ending room...
            </div>
          )}

          <div className="max-h-32 w-full max-w-md overflow-y-auto rounded-lg border border-ink-700 bg-ink-800 p-3 text-xs normal-case tracking-normal text-muted">
            <h3 className="mb-1 text-sm font-semibold text-brand">Move History</h3>
            {moveHistory.length === 0 && <div>No moves yet</div>}
            {pairMoves(moveHistory).map((row) => (
              <div key={row.number}>
                {row.number}. {row.white} {row.black}
              </div>
            ))}
          </div>
        </div>

        <Captures pieces={blackCaptures} className="mt-24" />
      </div>
    </div>
  );
}
