const express = require('express');
const passport = require('../services/passport');
const { userAuth } = require('../middelware/auth');
const authrouter = express.Router();
const { 
  Login, 
  Register, 
  Profile, 
  updateProfile, 
  get, 
  refreshtoken, 
  verifyOtp,
  userLogout,
  sendTokenRedirect
} = require('../controller/auth');

const CLIENT_URL = process.env.CLIENT_URL;

const saveOAuthRole = (req, res, next) => {
  const requestedRole = req.query.role;
  if (['donor', 'hospital'].includes(requestedRole)) {
    req.session.oauthRole = requestedRole;
  } else if (req.session) {
    delete req.session.oauthRole;
  }
  next();
};

// ─── Standard Auth Routes ─────────────────────────────────────────────────────
authrouter.post('/login', Login);
authrouter.post('/register', Register);
authrouter.post('/logout', userLogout);
authrouter.get('/profile', userAuth, Profile);
authrouter.post('/profile/update', userAuth, updateProfile);
authrouter.get('/profile/get', userAuth, get);
authrouter.get('/me', userAuth, get);
authrouter.post('/refreshtoken', refreshtoken);
authrouter.post('/verifyotp', verifyOtp);

// ─── Google OAuth Routes ──────────────────────────────────────────────────────
authrouter.get('/google', saveOAuthRole, passport.authenticate('google', { scope: ['profile', 'email'] }));
authrouter.get(
  '/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${CLIENT_URL}/auth?error=google_failed` }),
  (req, res) => sendTokenRedirect(res, req.user, req)
);

// ─── Facebook OAuth Routes ────────────────────────────────────────────────────
authrouter.get('/facebook', saveOAuthRole, passport.authenticate('facebook', { scope: ['email'] }));
authrouter.get(
  '/facebook/callback',
  passport.authenticate('facebook', { session: false, failureRedirect: `${CLIENT_URL}/auth?error=facebook_failed` }),
  (req, res) => sendTokenRedirect(res, req.user, req)
);

// ─── Twitter / X OAuth Routes ─────────────────────────────────────────────────
authrouter.get('/twitter', saveOAuthRole, passport.authenticate('twitter'));
authrouter.get(
  '/twitter/callback',
  passport.authenticate('twitter', { session: false, failureRedirect: `${CLIENT_URL}/auth?error=twitter_failed` }),
  (req, res) => sendTokenRedirect(res, req.user, req)
);

module.exports = authrouter;
