
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      select: false,
      minlength: 8,
    },

    role: {
      type: String,
      enum: ['admin', 'hospital', 'bloodbank', 'donor'],
      default: 'donor',
    },

    avatar: {
      type: String,
      default: null,
    },

    hospitalName: {
      type: String,
      trim: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    Verified: {
      type: Boolean,
      default: false,
    },

    welcomeSentAt: Date,
    welcomeEmailSentAt: Date,

    // OAuth Providers
    provider: {
      type: String,
      enum: ['local', 'google', 'facebook', 'twitter'],
      default: 'local',
    },

    googleId: {
      type: String,
      default: undefined,
    },

    facebookId: {
      type: String,
      default: undefined,
    },

    twitterId: {
      type: String,
      default: undefined,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ─── Unique OAuth Indexes ────────────────────────────────

userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } }
);

userSchema.index(
  { facebookId: 1 },
  { unique: true, partialFilterExpression: { facebookId: { $type: 'string' } } }
);

userSchema.index(
  { twitterId: 1 },
  { unique: true, partialFilterExpression: { twitterId: { $type: 'string' } } }
);

// ─── Password Hashing ────────────────────────────────────

userSchema.pre('save', async function () {
  if (!this.isModified('password') || !this.password) return;

  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

// ─── Password Comparison ─────────────────────────────────

userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password || typeof enteredPassword !== 'string') {
    return false;
  }

  return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
