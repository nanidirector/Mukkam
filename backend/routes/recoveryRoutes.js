const router = require("express").Router();

const { rateLimit } = require("express-rate-limit");
const { DataTypes } = require("sequelize");

const {
  createHash,
  randomBytes,
} = require("node:crypto");

const bcrypt = require("bcrypt");

const { sequelize, User } = require("../models");

// Password reset database model

const Reset = sequelize.define(
  "PasswordReset",
  {
    userId: {
      type: DataTypes.INTEGER.UNSIGNED,
      primaryKey: true,

      references: {
        model: User,
        key: "id",
      },

      onDelete: "CASCADE",
    },

    digest: {
      type: DataTypes.CHAR(64),
      allowNull: false,
    },

    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },

    version: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
  },

  {
    tableName: "password_resets",
    timestamps: false,
    underscored: true,
  }
);

// Hash reset codes

const hash = (value) =>
  createHash("sha256")
    .update(value)
    .digest("hex");

// 15 minutes

const windowMs = 15 * 60 * 1000;

// Rate limiting

const limit = (max, extra = {}) =>
  rateLimit({
    windowMs,
    limit: max,

    message: {
      message: "Please try again later.",
    },

    ...extra,
  });

// Validate incoming requests

router.use((req, res, next) => {

  res.set("Cache-Control", "no-store");

  if (
    !process.env.CLIENT_URL ||
    req.get("Origin") !== process.env.CLIENT_URL
  ) {
    return res.status(403).json({
      message: "Invalid origin.",
    });
  }

  const email = req.body?.email;

  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    return res.status(400).json({
      message: "Enter a valid email.",
    });
  }

  req.resetEmail = email.trim().toLowerCase();

  next();
});

// Send email using Resend

async function mail(to, subject, text) {

  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",

      headers: {
        Authorization:
          "Bearer " + process.env.RESEND_API_KEY,

        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [to],
        subject,
        text,
      }),

      signal: AbortSignal.timeout(10000),
    }
  );

  if (!response.ok) {
    throw new Error(
      "Email service rejected the request."
    );
  }
}

// Generate reset code

async function issue(email) {

  const user = await User.findOne({
    where: {
      email,
      isActive: true,
    },

    attributes: [
      "id",
      "email",
      "sessionVersion",
    ],
  });

  if (!user) return;

  const code = randomBytes(16).toString("hex");

  await Reset.upsert({
    userId: user.id,
    digest: hash(code),
    version: user.sessionVersion,
    expiresAt: new Date(Date.now() + windowMs),
  });

  await mail(
    user.email,
    "StayTrail password reset",

    `Your single-use code expires in 15 minutes.

${code}

Do not share this code with anyone.`
  );
}

// Forgot password API

router.post(
  "/forgot",

  limit(15),

  limit(3, {
    keyGenerator: (req) => hash(req.resetEmail),
  }),

  (req, res) => {

    if (
      !process.env.RESEND_API_KEY ||
      !process.env.MAIL_FROM
    ) {
      return res.status(503).json({
        message: "Email delivery is not configured.",
      });
    }

    res.status(202).json({
      message: "If the account exists, check your inbox.",
    });

    issue(req.resetEmail).catch(() => {
      console.error("Reset email failed.");
    });
  }
);

// Reset password API

router.post(
  "/reset",
  limit(20),

  async (req, res, next) => {

    try {

      const { code, password } = req.body;

      if (
        typeof password !== "string" ||
        [...password].length < 15 ||
        Buffer.byteLength(password) > 72
      ) {
        return res.status(400).json({
          message:
            "Use at least 15 characters and at most 72 UTF-8 bytes.",
        });
      }

      const invalid = () =>
        res.status(400).json({
          message: "Invalid or expired reset code.",
        });

      if (
        typeof code !== "string" ||
        !/^[a-f0-9]{32}$/.test(code)
      ) {
        return invalid();
      }

      const changed = await sequelize.transaction(
        async (transaction) => {

          const lock = transaction.LOCK.UPDATE;

          const user = await User.findOne({

            where: {
              email: req.resetEmail,
              isActive: true,
            },

            attributes: [
              "id",
              "email",
              "sessionVersion",
            ],

            transaction,
            lock,
          });

          if (!user) return false;

          const reset = await Reset.findByPk(
            user.id,
            {
              transaction,
              lock,
            }
          );

          if (
            !reset ||
            reset.version !== user.sessionVersion ||
            reset.expiresAt <= new Date() ||
            reset.digest !== hash(code)
          ) {
            return false;
          }

          await user.update(
            {
              passwordHash: await bcrypt.hash(
                password,
                12
              ),

              sessionVersion:
                user.sessionVersion + 1,
            },

            { transaction }
          );

          await reset.destroy({ transaction });

          return user.email;
        }
      );

      if (!changed) return invalid();

      res.json({
        message: "Password updated. Sign in again.",
      });

      mail(
        changed,
        "StayTrail password changed",
        "Your password was changed. Contact support if this was not you."
      ).catch(() => {
        console.error(
          "Password change notice failed."
        );
      });

    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;

// Create the required database table

if (require.main === module) {

  Reset.sync()
    .then(() => {
      console.log("Password reset table ready.");
    })

    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })

    .finally(() => sequelize.close());
}