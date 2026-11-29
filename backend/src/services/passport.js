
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

const authenticateUser = async (profile, provider) => {
  const providerId = `${provider}Id`;
  const email = profile.emails?.[0]?.value?.toLowerCase();

  // Only trust Google's explicit email verification claim.
  const verified =
    provider === 'google' &&
    (profile._json?.email_verified === true ||
     profile._json?.email_verified === 'true');

  // Find existing provider account.
  let user = await User.findOne({ [providerId]: profile.id });

  if (user) return user;

  // Never automatically link accounts by email.
  if (email && await User.exists({ email })) {
    throw new Error('Account already exists. Use your original login method.');
  }

  // Fallback for providers that do not return email.
  const safeEmail =
    email || `oauth-${provider}-${profile.id}@users.invalid`;

  return User.create({
    name: profile.displayName || `${provider} User`,
    email: safeEmail,
    [providerId]: profile.id,
    avatar: profile.photos?.[0]?.value,
    provider,
    role: resolveRole(email, verified),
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
    new Strategy(options, async (accessToken, refreshToken, profile, done) => {
      try {
        const user = await authenticateUser(profile, name);
        return done(null, user);
      } catch (error) {
        return done(error, null);
      }
    })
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
