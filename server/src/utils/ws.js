const { WebSocketServer, WebSocket } = require('ws');
const jwt = require('jsonwebtoken');

const socketsByUser = new Map();

function attach(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket, req) => {
    // Browsers cannot set headers on WebSocket, so the JWT arrives as a query parameter
    let user;
    try {
      const token = new URL(req.url, 'http://localhost').searchParams.get('token');
      user = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      socket.close(4001, 'Unauthorized');
      return;
    }

    const sockets = socketsByUser.get(user.id) ?? new Set();
    sockets.add(socket);
    socketsByUser.set(user.id, sockets);

    socket.isAlive = true;
    socket.on('pong', () => {
      socket.isAlive = true;
    });
    socket.on('close', () => {
      sockets.delete(socket);
      if (sockets.size === 0) {
        socketsByUser.delete(user.id);
      }
    });
  });

  // Drops connections whose tab is gone so the registry does not grow forever
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.isAlive) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, 30 * 1000);
  heartbeat.unref();
  wss.on('close', () => clearInterval(heartbeat));

  return wss;
}

function pushToUser(userId, payload) {
  const sockets = socketsByUser.get(userId);
  if (!sockets) {
    return;
  }
  const data = JSON.stringify(payload);
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(data);
    }
  }
}

module.exports = { attach, pushToUser };