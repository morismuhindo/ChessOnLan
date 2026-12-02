import { useSearchParams } from 'react-router-dom';
import { UserCircleIcon } from '@heroicons/react/24/solid';
import ChessBoard from '../components/ChessBoard';
import RoomCode from '../components/RoomCode';

export default function PlayPage() {
  const [params] = useSearchParams();

  const roomCode = params.get('room') || 'default';
  const playerName = params.get('name') || 'Anonymous';
  const role = params.get('role') === 'creator' ? 'creator' : 'joiner';
  const roomName = params.get('roomName') || 'Chess Room';
  const timerMinutes = Number(params.get('timer')) || 15;

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-3 py-8 text-paper">
      <div className="absolute inset-0 -z-10">
        <div className="h-full w-full bg-[url('/images/chessboard_pattern.svg')] bg-repeat opacity-10" />
        <div className="pointer-events-none absolute left-1/2 top-1/3 h-96 w-96 -translate-x-1/2 animate-pulse-glow rounded-full bg-brand/10 blur-3xl" />
      </div>

      <header className="mb-8 space-y-4 text-center">
        <div className="flex items-center justify-center">
          <RoomCode code={roomCode} />
        </div>
        <div className="flex items-center justify-center gap-3">
          <UserCircleIcon className="h-9 w-9 text-brand" />
          <p className="text-2xl font-extrabold text-brand md:text-3xl">
            Welcome, <span className="text-paper">{playerName}</span>!
          </p>
        </div>
      </header>

      <div className="w-full max-w-3xl rounded-3xl border border-ink-700 bg-ink-900/90 p-4 shadow-2xl sm:p-8">
        <ChessBoard
          roomCode={roomCode}
          playerName={playerName}
          role={role}
          roomName={roomName}
          timerMinutes={timerMinutes}
        />
      </div>
    </main>
  );
}
