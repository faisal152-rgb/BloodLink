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
});

sessionClient.on('connect', () => console.log('Session Redis connected'));
sessionClient.on('error', (err) => console.error('Session Redis error:', err.message));

sessionClient.connect().catch((err) => {
    console.error('Session Redis connect error:', err.message);
});

redisClient.sessionClient = sessionClient;

module.exports = redisClient;
