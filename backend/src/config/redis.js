const Redis = require('ioredis');
const { createClient } = require('redis');

const redisClient = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
});

redisClient.on('connect', () => console.log('Redis connected'));
redisClient.on('error', (err) => console.error('Redis error:', err.message));

// Dedicated node-redis client required by connect-redis v10+
const sessionClient = createClient({
    url: process.env.REDIS_URL,
    socket: {
        connectTimeout: 20000,
        reconnectStrategy: (retries) => Math.min(retries * 500, 5000),
    },
});

sessionClient.on('connect', () => console.log('Session Redis connected'));
sessionClient.on('error', (err) => console.error('Session Redis error:', err.message));

sessionClient.connect().catch((err) => {
    console.error('Session Redis connect error:', err.message);
});

redisClient.sessionClient = sessionClient;

module.exports = redisClient;
