const mineflayer = require('mineflayer');
const http = require('http');
const fs = require('fs');
const path = require('path');

let fileSettings = {};
const settingsPath = path.join(__dirname, 'settings.json');
if (fs.existsSync(settingsPath)) {
  try {
    fileSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  } catch (err) {
    console.error('[CONFIG] Failed to parse settings.json:', err.message);
    process.exit(1);
  }
}

const CONFIG = {
  host: process.env.MC_HOST || fileSettings.host || 'LaptasmpS2.aternos.me',
  port: parseInt(process.env.MC_PORT || fileSettings.port || '34931', 10),
  username: process.env.MC_USERNAME || fileSettings.username || 'AFK_Bot',
  version: process.env.MC_VERSION || fileSettings.version || false,
  auth: process.env.MC_AUTH || fileSettings.auth || 'offline',
  reconnectDelayMs: parseInt(fileSettings.reconnectDelayMs || '15000', 10),
  httpPort: parseInt(process.env.PORT || fileSettings.httpPort || '3000', 10)
};

http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Bot is running.\n');
}).listen(CONFIG.httpPort, () => {
  console.log(`[HTTP] Listening on port ${CONFIG.httpPort}`);
});

let bot = null;
let reconnectTimer = null;
let antiAfkInterval = null;
let isReconnecting = false;

function clearBotTimers() {
  if (antiAfkInterval) {
    clearInterval(antiAfkInterval);
    antiAfkInterval = null;
  }
}

function scheduleReconnect(reason) {
  if (isReconnecting) return;
  isReconnecting = true;

  clearBotTimers();

  if (bot) {
    bot.removeAllListeners();
    try {
      bot.end();
    } catch (_) {}
    bot = null;
  }

  console.log(`[BOT] Disconnected (${reason}). Reconnecting in ${CONFIG.reconnectDelayMs / 1000}s...`);

  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    isReconnecting = false;
    startBot();
  }, CONFIG.reconnectDelayMs);
}

function startAntiAfk(activeBot) {
  clearBotTimers();

  antiAfkInterval = setInterval(() => {
    if (!activeBot || !activeBot.entity) return;

    try {
      activeBot.setControlState('jump', true);
      setTimeout(() => {
        if (activeBot && activeBot.entity) {
          activeBot.setControlState('jump', false);
        }
      }, 250);

      const yaw = activeBot.entity.yaw + (Math.random() - 0.5) * 0.6;
      const pitch = (Math.random() - 0.5) * 0.3;
      activeBot.look(yaw, pitch, false);
    } catch (err) {
      console.error('[AFK] Error:', err.message);
    }
  }, 20000);
}

function startBot() {
  console.log(`[BOT] Connecting to ${CONFIG.host}:${CONFIG.port} as ${CONFIG.username}...`);

  const options = {
    host: CONFIG.host,
    port: CONFIG.port,
    username: CONFIG.username,
    auth: CONFIG.auth
  };

  if (CONFIG.version && CONFIG.version !== 'false') {
    options.version = CONFIG.version;
  }

  bot = mineflayer.createBot(options);

  bot.once('login', () => {
    isReconnecting = false;
    console.log(`[BOT] Logged in as ${bot.username}`);
  });

  bot.once('spawn', () => {
    console.log('[BOT] Spawned in world.');
    startAntiAfk(bot);
  });

  bot.on('kicked', (reason) => {
    console.log('[BOT] Kicked:', reason);
  });

  bot.on('error', (err) => {
    console.error('[BOT] Error:', err.message);
    scheduleReconnect(err.code || err.message);
  });

  bot.on('end', (reason) => {
    scheduleReconnect(reason || 'end');
  });
}

process.on('uncaughtException', (err) => {
  console.error('[PROCESS] Uncaught Exception:', err);
  scheduleReconnect('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  console.error('[PROCESS] Unhandled Rejection:', reason);
});

startBot();
