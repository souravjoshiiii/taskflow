let io = null;

const attachRealtime = (server) => {
  try {
    const { Server } = require('socket.io');
    io = new Server(server, {
      cors: {
        origin: process.env.CORS_ORIGIN || process.env.FRONTEND_URL || true,
        credentials: true
      }
    });
    io.on('connection', (socket) => {
      socket.on('project:join', (projectId) => socket.join(`project:${projectId}`));
      socket.on('project:leave', (projectId) => socket.leave(`project:${projectId}`));
    });
  } catch (error) {
    io = null;
  }
};

const emitProject = (projectId, event, payload) => {
  if (io && projectId) io.to(`project:${projectId}`).emit(event, payload);
};

module.exports = { attachRealtime, emitProject };
