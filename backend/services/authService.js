const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { Validator } = require("sequelize");

const { User } = require("../models");

const AppError = require("../utils/AppError");


// JWT configuration

const secret = process.env.JWT_SECRET;

if (!/^[a-f0-9]{64}$/i.test(secret || "")) {

    throw new Error(
        "JWT_SECRET must contain 64 hex characters"
    );
}

const ttl = 15 * 60;

const dummyHash = bcrypt.hashSync(
    "unused-password",
    12
);


// Return only safe user information

function publicUser({ id, name, email, role }) {

    return {
        id,
        name,
        email,
        role
    };
}


// Validate email and password

function credentials(body) {

    const email =
        typeof body?.email === "string"
            ? body.email.trim().toLowerCase()
            : "";

    const password = body?.password;

    if (
        email.length > 254 ||
        !Validator.isEmail(email)
    ) {

        throw new AppError(
            "Enter a valid email address",
            400
        );
    }

    if (
        typeof password !== "string" ||
        !password ||
        Buffer.byteLength(password, "utf8") > 72
    ) {

        throw new AppError(
            "Password required, maximum 72 UTF-8 bytes",
            400
        );
    }

    return {
        email,
        password
    };
}


// Register customer

async function register(body) {

    const {
        email,
        password
    } = credentials(body);

    const name =
        typeof body.name === "string"
            ? body.name.trim()
            : "";

    if (name.length < 2 || name.length > 100) {

        throw new AppError(
            "Name must be 2 to 100 characters",
            400
        );
    }

    if ([...password].length < 15) {

        throw new AppError(
            "Use at least 15 characters",
            400
        );
    }

    const passwordHash = await bcrypt.hash(
        password,
        12
    );

    const user = await User.create({

        name,
        email,
        passwordHash,
        role: "customer"
    });

    return publicUser(user);
}


// Login customer

async function login(body) {

    const {
        email,
        password
    } = credentials(body);

    const user = await User.unscoped().findOne({

        where: {
            email
        },

        attributes: [
            "id",
            "name",
            "email",
            "role",
            "isActive",
            "passwordHash",
            "sessionVersion"
        ]
    });

    const valid = await bcrypt.compare(
        password,
        user?.passwordHash || dummyHash
    );

    if (!user?.isActive || !valid) {

        throw new AppError(
            "Invalid email or password",
            401
        );
    }

    const token = jwt.sign(

        {
            sv: user.sessionVersion
        },

        secret,

        {
            subject: String(user.id),
            algorithm: "HS256",
            expiresIn: ttl
        }
    );

    return {
        token,
        user: publicUser(user)
    };
}


// Verify JWT and retrieve current user

async function currentUser(token) {

    let claims;

    try {

        claims = jwt.verify(
            token,
            secret,
            {
                algorithms: ["HS256"]
            }
        );

    } catch {

        throw new AppError(
            "Please sign in again",
            401
        );
    }

    const user = await User.findByPk(
        Number(claims.sub)
    );

    if (
        !user?.isActive ||
        user.sessionVersion !== claims.sv
    ) {

        throw new AppError(
            "Please sign in again",
            401
        );
    }

    return user;
}


// Invalidate previous authentication tokens

async function logout(user) {

    await User.increment(
        "sessionVersion",
        {
            where: {
                id: user.id,
                sessionVersion: user.sessionVersion
            }
        }
    );
}


module.exports = {

    register,
    login,
    currentUser,
    logout,
    publicUser,
    ttl
};