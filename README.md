![Play Chess](./public/images/chess_logo.svg)

# Play Chess
**Local Network Chess Arena**

A real-time multiplayer chess game for your local network. Create or join private rooms, play with clocks, and see captured pieces and move history.

## Features

- Create or join rooms with a 7-digit code
- Real-time moves over WebSockets (Socket.IO)
- Per-player countdown clocks that run while both players are connected
- Checkmate, stalemate, draw and time-out detection
- Captured pieces, move history, thinking messages and confetti for the winner
- Restart a game any time; the room creator can end the room
- Works on phones and desktops

## Tech stack

- **Client:** React 19, Vite, TypeScript, React Router, Tailwind CSS 4, react-chessboard, chess.js
- **Server:** Node.js, Express, Socket.IO (TypeScript, run with tsx)

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
```

### Development

```bash
npm run dev
```

This starts the game server on port 3000 and the Vite dev server on port 5173. The terminal prints a `Network:` address; players on the same Wi-Fi or LAN open that address in their browser.

### Play on your network (production build)

```bash
npm run build
npm start
```

The server then serves the built app and the game on one port (3000 by default, change it with `PORT=4000 npm start`). Open the printed `Network:` address on every device.

If other devices cannot connect, allow the port through your computer's firewall.

## How to play

1. One player chooses **Create Room**, enters a name and a room name, and shares the generated code.
2. The other player chooses **Join Room**, enters a name and the code.
3. The creator plays white, the joiner plays black. Clocks start when both players are connected.
4. After a game, either player can press **Restart Game**. Only the creator can **End Room**.

Each player has a 15-minute clock. To change it, edit `timerMinutes` default in `src/pages/PlayPage.tsx`.

## Project structure

```
server/index.ts            Express + Socket.IO server (serves dist/ when built)
src/main.tsx               App entry, router
src/App.tsx                Routes and toast styling
src/pages/HomePage.tsx     Create / join form
src/pages/PlayPage.tsx     Game page
src/components/ChessBoard.tsx   Game board, clocks, sockets, game logic
src/components/RoomCode.tsx     Copyable room code
src/hooks/useBoardWidth.ts      Responsive board size
src/constants/index.ts     Thinking messages
src/index.css              Tailwind theme (colour palette)
public/images/             Logo and background art
```

## Colour palette

All colours live in `src/index.css` under `@theme`:

| Role | Colour |
| --- | --- |
| Page and panels | `ink-950` to `ink-600` (charcoal) |
| Text | `paper` (warm white), `muted` (grey) |
| Primary accent | `brand` gold, used for headings and main buttons |
| Live / active | `accent` teal, used for the turn indicator and "copied" |
| Danger | `danger` red, used for End Room and low clock |
| Board squares | walnut (`#a77b55`) and cream (`#ecdcb8`), set in `ChessBoard.tsx` |

## Socket events

| Event | Direction | Payload | Description |
| --- | --- | --- | --- |
| `join` | client to server | `{ room, name, role }` | Join or create a room |
| `player-joined` | server to client | `{ name }` | The joiner arrived (sent to the creator) |
| `room-creator` | server to client | `{ name }` | Creator's name (sent to the joiner) |
| `room-info` | server to client | `{ creatorName, joinerName }` | Names in the room |
| `request-room-info` | client to server | `{ room }` | Ask for the room info |
| `move` | client to server | `{ room, move }` | Send a move |
| `opponent-move` | server to client | `move` | Receive the opponent's move |
| `restart` | both | `{ room }` | Restart the game |
| `end-room` | both | `{ room, winner, reason }` | End the room |
| `check-room` | client to server | `{ room }` | Ask if a room exists |
| `room-exists` | server to client | `boolean` | Answer to `check-room` |
| `invalid-room` | server to client | none | Joiner used a code that does not exist |

## Acknowledgements

chess.js, react-chessboard, socket.io, canvas-confetti, react-hot-toast, Heroicons.  Muhindo Moris the developer
