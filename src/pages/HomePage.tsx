import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { io } from 'socket.io-client';
import { PlusIcon, UserGroupIcon } from '@heroicons/react/24/solid';

type Mode = 'create' | 'join';

const generateRoomCode = () => Math.floor(1000000 + Math.random() * 9000000).toString();

function Field({
  label,
  value,
  onChange,
  readOnly = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
}) {
  return (
    <div className="relative">
      <input
        type="text"
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
        className={`peer w-full rounded-md border bg-transparent px-3 pb-2 pt-5 text-paper transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40 ${
          readOnly ? 'cursor-not-allowed border-ink-700 text-muted' : 'border-ink-600'
        }`}
      />
      <label
        className={`pointer-events-none absolute left-3 bg-ink-900 px-1 text-muted transition-all duration-200 peer-focus:-top-2 peer-focus:text-sm peer-focus:text-brand ${
          value ? '-top-2 text-sm text-brand' : 'top-3.5'
        }`}
      >
        {label}
      </label>
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('join');
  const [playerName, setPlayerName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomCode, setRoomCode] = useState('');

  const isCreating = mode === 'create';

  const switchMode = (next: Mode) => {
    setMode(next);
    setRoomCode(next === 'create' ? generateRoomCode() : '');
    if (next === 'join') setRoomName('');
  };

  const openGame = (role: 'creator' | 'joiner') => {
    const params = new URLSearchParams({ room: roomCode.trim(), name: playerName.trim(), role });
    if (role === 'creator') params.set('roomName', roomName.trim());
    navigate(`/play?${params}`);
  };

  const handleSubmit = () => {
    if (!playerName.trim()) return void toast.error('Please enter your name.', { icon: '⚠️' });
    if (!roomCode.trim()) return void toast.error('Please enter a room code.', { icon: '⚠️' });
    if (isCreating && !roomName.trim()) return void toast.error('Please enter a room name.', { icon: '⚠️' });

    if (isCreating) {
      openGame('creator');
      return;
    }

    const socket = io();
    socket.on('connect_error', () => {
      toast.error('Could not reach the game server.', { icon: '❌' });
      socket.disconnect();
    });
    socket.on('connect', () => socket.emit('check-room', { room: roomCode.trim() }));
    socket.on('room-exists', (exists: boolean) => {
      if (exists) openGame('joiner');
      else toast.error('Invalid room code! Room does not exist.', { icon: '❌' });
      socket.disconnect();
    });
  };

  const tabClass = (active: boolean) =>
    `flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 md:text-base ${
      active ? 'bg-brand text-ink-950 shadow' : 'text-muted hover:animate-tab-wiggle hover:text-paper'
    }`;

  return (
    <main className="relative flex min-h-screen overflow-hidden bg-ink-950 text-paper">
      <div className="absolute inset-0 -z-10">
        <div className="h-full w-full bg-[url('/images/chessboard_pattern.svg')] bg-repeat opacity-10" />
        <img
          src="/images/knight_shadow.svg"
          alt=""
          width={500}
          height={500}
          className="pointer-events-none absolute left-0 top-10 opacity-20 blur-2xl"
        />
        <img
          src="/images/pawn.svg"
          alt=""
          width={40}
          height={40}
          className="absolute bottom-20 right-10 animate-float-slow opacity-30"
        />
        <div className="pointer-events-none absolute left-1/4 top-1/2 h-96 w-96 animate-pulse-glow rounded-full bg-brand/10 blur-3xl" />
      </div>

      <div className="z-10 flex w-full flex-col items-start justify-center space-y-8 p-6 md:p-16">
        <div className="mb-2 flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-ink-800 shadow-inner">
            <img src="/images/chess_logo.svg" alt="Chess knights logo" width={56} height={56} />
          </div>
          <div className="flex flex-col leading-none">
            <h1 className="select-none text-4xl font-extrabold text-brand">Play Chess</h1>
            <span className="select-none text-lg font-semibold text-muted">Local Network Chess Arena</span>
          </div>
        </div>

        <div className="flex w-full max-w-md rounded-full border border-ink-700 bg-ink-800 p-1 shadow-inner">
          <button onClick={() => switchMode('join')} className={tabClass(!isCreating)}>
            <UserGroupIcon className="h-5 w-5" />
            Join Room
          </button>
          <button onClick={() => switchMode('create')} className={tabClass(isCreating)}>
            <PlusIcon className="h-5 w-5" />
            Create Room
          </button>
        </div>

        <div className="w-full max-w-md space-y-6 rounded-2xl border border-ink-700 bg-ink-900 p-6 shadow-xl">
          <Field label="Your Name" value={playerName} onChange={setPlayerName} />
          {isCreating && <Field label="Room Name" value={roomName} onChange={setRoomName} />}
          <Field
            label={isCreating ? 'Generated Room Code' : 'Room Code'}
            value={roomCode}
            onChange={setRoomCode}
            readOnly={isCreating}
          />
          <button
            onClick={handleSubmit}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand py-3 font-semibold text-ink-950 shadow-md transition hover:bg-brand-soft focus:outline-none focus:ring-2 focus:ring-brand/60"
          >
            {isCreating ? <PlusIcon className="h-5 w-5" /> : <UserGroupIcon className="h-5 w-5" />}
            <span>{isCreating ? 'Create Room' : 'Join Room'}</span>
          </button>
        </div>
      </div>

      <div className="absolute right-0 top-0 hidden h-full w-1/2 md:block">
        <img
          src="/images/chess_landing_bg.svg"
          alt=""
          className="h-full w-full object-contain opacity-90"
        />
      </div>
    </main>
  );
}
