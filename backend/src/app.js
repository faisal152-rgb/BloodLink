
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const dotenv = require("dotenv");
const path = require("path");

// Load environment variables BEFORE importing Passport and other services
dotenv.config({
  path: path.join(__dirname, "..", ".env"),
});

// Configurations
const session = require("express-session");
const { RedisStore } = require("connect-redis");
const redisClient = require("./config/redis");
const cookieParser = require("cookie-parser");
const passport = require("./services/passport");
const connectDB = require("./config/db");
const { startKeepAlive } = require("./utils/keepAlive");

// Start email worker
require("./utils/emailWorker");

// Models
require("./models/User");
require("./models/Donor");
require("./models/BloodRequest");

// Routes
const authRoutes = require("./routes/auth");
const donorRoutes = require("./routes/donor");
const requestRoutes = require("./routes/request");
const dashboardRoutes = require("./routes/dashboard");
const locationRoutes = require("./routes/location");
const notificationRoutes = require("./routes/notification");
const adminRoutes = require("./routes/admin");
const inventoryRoutes = require("./routes/inventory");

const app = express();

// Trust Render proxy
app.set("trust proxy", 1);

// Allowed frontend origins
const allowedOrigins = [
  process.env.CLIENT_URL?.replace(/\/$/, ""),
].filter(Boolean);

// CORS
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);

      const cleanOrigin = origin.replace(/\/$/, "");

      if (
        allowedOrigins.includes(cleanOrigin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(cleanOrigin)
      ) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "user-email",
    ],
  })
);

// Security
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        connectSrc: [
          "'self'",
          "https://*.google.com",
          "https://*.gstatic.com",
          "https://*.facebook.com",
          "https://*.twitter.com",
        ],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https:"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  })
);

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Request logger
app.use((req, res, next) => {
  res.on("finish", () => {
    console.log(
      `[${new Date().toLocaleTimeString()}] ${res.statusCode} ${req.method} ${req.originalUrl}`
    );
  });

  next();
});

// Redis-backed session
app.use(
  session({
    store: new RedisStore({
      client: redisClient.sessionClient,
      prefix: "sess:",
    }),
    secret: process.env.SESSION_SECRET || process.env.JWT_SECRET,
    resave: false,
    saveUninitialized: false,
    proxy: true,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite:
        process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 60 * 60 * 1000,
    },
  })
);

// Passport
app.use(passport.initialize());
app.use(passport.session());

// Utility routes
app.get("/.well-known/appspecific/com.chrome.devtools.json", (req, res) => {
  res.sendStatus(204);
});

app.get("/favicon.ico", (req, res) => {
  res.sendStatus(204);
});

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/auth", authRoutes);

// Donor routes
app.use("/api/donors", donorRoutes);
app.use("/donors", donorRoutes);

// Blood request routes
app.use("/api/requests", requestRoutes);
app.use("/requests", requestRoutes);

// Dashboard routes
app.use("/api/dashboard", dashboardRoutes);
app.use("/dashboard", dashboardRoutes);

// Location routes
app.use("/api/locations", locationRoutes);
app.use("/locations", locationRoutes);

// Notification routes
app.use("/api/notifications", notificationRoutes);
app.use("/notifications", notificationRoutes);

// Admin routes
app.use("/api/admins", adminRoutes);
app.use("/admins", adminRoutes);

// Inventory routes
app.use("/api/inventory", inventoryRoutes);
app.use("/inventory", inventoryRoutes);

// Social links
app.get("/api/social-links", (req, res) => {
  res.status(200).json({
    whatsapp: process.env.WHATSAPP_LINK,
    facebook: process.env.FACEBOOK_LINK,
    instagram: process.env.INSTAGRAM_LINK,
    twitter: process.env.TWITTER_LINK,
  });
});

app.get("/social-links", (req, res) => {
  res.redirect("/api/social-links");
});

// Health check
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "BloodLink API is running",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.originalUrl,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("[API Error]:", err.message);

  if (res.headersSent) {
    return next(err);
  }

  res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : err.message,
  });
});

// Database and keep-alive startup
connectDB();
startKeepAlive();

module.exports = { app };
