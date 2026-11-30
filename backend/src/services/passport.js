
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const TwitterStrategy = require('passport-twitter').Strategy;
const User = require('../models/User');

// ─── Role Management ─────────────────────────────────────

const resolveRole = (email, verified) => {
  if (!email || !verified) return 'donor';

  const normalized = email.toLowerCase();

  const roles = {
    ADMIN_EMAILS: 'admin',
    HOSPITAL_EMAILS: 'hospital',
    BLOODBANK_EMAILS: 'bloodbank',
  };

  for (const [key, role] of Object.entries(roles)) {
    const emails = (process.env[key] || '')
      .split(',')
      .map(e => e.trim().toLowerCase());

    if (emails.includes(normalized)) return role;
  }

  return 'donor';
};

// ─── Common OAuth Handler ────────────────────────────────

const authenticateUser = async (profile, provider, requestedRole) => {
  const providerId = `${provider}Id`;
  const email = profile.emails?.[0]?.value?.toLowerCase();
  const safeRequestedRole = ['donor', 'hospital'].includes(requestedRole) ? requestedRole : null;

  // Only trust Google's explicit email verification claim.
  const verified =
    provider === 'google' &&
    (profile._json?.email_verified === true ||
     profile._json?.email_verified === 'true');

  // Find existing provider account.
  let user = await User.findOne({ [providerId]: profile.id });

  if (user) {
    // Allow switching between donor/hospital when explicitly selected during OAuth sign-in,
    // without ever downgrading admin/bloodbank accounts.
    if (
      safeRequestedRole &&
      ['donor', 'hospital'].includes(user.role) &&
      user.role !== safeRequestedRole
    ) {
      user.role = safeRequestedRole;
      await user.save();
    }
    return user;
  }

  // Never automatically link accounts by email.
  if (email && await User.exists({ email })) {
    throw new Error('Account already exists. Use your original login method.');
  }

  // Fallback for providers that do not return email.
  const safeEmail =
    email || `oauth-${provider}-${profile.id}@users.invalid`;

  const envRole = resolveRole(email, verified);
  const finalRole = envRole !== 'donor' ? envRole : (safeRequestedRole || 'donor');

  return User.create({
    name: profile.displayName || `${provider} User`,
    email: safeEmail,
    [providerId]: profile.id,
    avatar: profile.photos?.[0]?.value,
    provider,
    role: finalRole,
    Verified: verified,
  });
};

// ─── Strategy Registration ───────────────────────────────

const registerStrategy = (name, Strategy, options) => {
  if (!options.clientID && !options.consumerKey) {
    console.warn(`[OAuth] ${name} disabled: Missing credentials`);
    return;
  }

  if (
    !options.clientSecret &&
    !options.consumerSecret
  ) {
    console.warn(`[OAuth] ${name} disabled: Missing secret`);
    return;
  }

  if (!options.callbackURL) {
    console.warn(`[OAuth] ${name} disabled: Missing callback URL`);
    return;
  }

  passport.use(
    name,
    new Strategy(
      { ...options, passReqToCallback: true },
      async (req, accessToken, refreshToken, profile, done) => {
        try {
          // Try to decode role from state parameter first (survives OAuth round-trip)
          let requestedRole = null;
          const rawState = req.query?.state;
          if (rawState) {
            try {
              const decoded = JSON.parse(Buffer.from(rawState, 'base64url').toString());
              if (['donor', 'hospital'].includes(decoded?.role)) {
                requestedRole = decoded.role;
              }
            } catch (_) { /* ignore malformed state */ }
          }
          // Fall back to session if state didn't carry the role
          if (!requestedRole && req.session?.oauthRole) {
            requestedRole = req.session.oauthRole;
          }
          if (req.session) delete req.session.oauthRole;

          const user = await authenticateUser(profile, name, requestedRole);
          return done(null, user);
        } catch (error) {
          return done(error, null);
        }
      }
    )
  );

  console.info(`[OAuth] ${name} configured`);
};

// ─── Google ──────────────────────────────────────────────

const googleCallbackURL = process.env.GOOGLE_CALLBACK_URL;

console.log("[Google OAuth] Callback URL:", googleCallbackURL);

registerStrategy("google", GoogleStrategy, {
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: googleCallbackURL,
  scope: ["profile", "email"],
  state: true,
  proxy: true,
});
// ─── Facebook ────────────────────────────────────────────

registerStrategy('facebook', FacebookStrategy, {
  clientID: process.env.FACEBOOK_APP_ID,
  clientSecret: process.env.FACEBOOK_APP_SECRET,
  callbackURL: process.env.FACEBOOK_CALLBACK_URL,
  profileFields: ['id', 'displayName', 'emails', 'photos'],
  state: true,
  proxy: process.env.NODE_ENV === 'production',
});

// ─── Twitter / X ─────────────────────────────────────────

registerStrategy('twitter', TwitterStrategy, {
  consumerKey: process.env.TWITTER_CONSUMER_KEY,
  consumerSecret: process.env.TWITTER_CONSUMER_SECRET,
  callbackURL: process.env.TWITTER_CALLBACK_URL,
  includeEmail: true,
  proxy: process.env.NODE_ENV === 'production',
});

module.exports = passport;
