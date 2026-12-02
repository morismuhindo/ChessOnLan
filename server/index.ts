import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';

type Room = {
  creatorName: string;
  joinerName?: string;
  creatorSocketId?: string;
  joinerSocketId?: string;
};

type JoinPayload = { room: string; name: string; role: 'creator' | 'joiner' };

const port = Number(process.env.PORT) || 3000;
const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const rooms: Record<string, Room> = {};

const app = express();

if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((_req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

const server = createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const roomInfo = (room: string) => ({
  creatorName: rooms[room]?.creatorName || '',
  joinerName: rooms[room]?.joinerName || '',
});

io.on('connection', (socket) => {
  socket.on('join', ({ room, name, role }: JoinPayload) => {
    const clients = io.sockets.adapter.rooms.get(room);

    if (!clients && role === 'joiner') {
      socket.emit('invalid-room');
      return;
    }

    socket.join(room);

    const existing: Room | undefined = rooms[room];

    if (role === 'creator') {
      rooms[room] = { ...existing, creatorName: name, creatorSocketId: socket.id };
    } else {
      rooms[room] = existing
        ? { ...existing, joinerName: name, joinerSocketId: socket.id }
        : { creatorName: '', joinerName: name, joinerSocketId: socket.id };
      socket.to(room).emit('player-joined', { name });
      socket.emit('room-creator', { name: rooms[room].creatorName });
      socket.emit('message', 'You have successfully joined the room.');
    }

    io.to(room).emit('room-info', roomInfo(room));
    console.log(`${socket.id} joined room ${room} as ${name} (${role})`);
  });

  socket.on('request-room-info', ({ room }: { room: string }) => {
    socket.emit('room-info', roomInfo(room));
  });

  socket.on('move', ({ room, move }) => {
    socket.to(room).emit('opponent-move', move);
  });

  socket.on('restart', ({ room }: { room: string }) => {
    socket.to(room).emit('restart');
  });

  socket.on('end-room', ({ room, winner, reason }) => {
    socket.to(room).emit('end-room', { winner, reason });
    delete rooms[room];
    io.socketsLeave(room);
    console.log(`Room ${room} ended. Winner: ${winner}, Reason: ${reason}`);
  });

  socket.on('check-room', ({ room }: { room: string }) => {
    socket.emit('room-exists', Boolean(io.sockets.adapter.rooms.get(room)));
  });

  socket.on('disconnect', () => {
    for (const [room, info] of Object.entries(rooms)) {
      if (info.creatorSocketId === socket.id) {
        delete rooms[room];
        io.to(room).emit('end-room', { winner: null, reason: 'Creator disconnected' });
        io.socketsLeave(room);
      } else if (info.joinerSocketId === socket.id) {
        rooms[room].joinerName = '';
        rooms[room].joinerSocketId = undefined;
        io.to(room).emit('room-info', roomInfo(room));
      }
    }
    console.log('Client disconnected:', socket.id);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Chess server listening on port ${port}`);
  const hosts = Object.values(networkInterfaces())
    .flat()
    .filter((net) => net?.family === 'IPv4' && !net.internal)
    .map((net) => net!.address);
  const clientPort = existsSync(distDir) ? port : 5173;
  console.log(`  Local:   http://localhost:${clientPort}`);
  hosts.forEach((host) => console.log(`  Network: http://${host}:${clientPort}`));
});
