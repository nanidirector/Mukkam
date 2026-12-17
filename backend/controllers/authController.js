const auth = require("../services/authService");

const asyncHandler = require("../utils/asyncHandler");


// Cookie configuration

const cookie = {

    httpOnly: true,

    secure: process.env.NODE_ENV === "production",

    sameSite: "strict",

    path: "/"
};


// Register

exports.register = asyncHandler(
    async (req, res) => {

        const user = await auth.register(req.body);

        res.status(201).json({
            success: true,
            user
        });
    }
);


// Login

exports.login = asyncHandler(
    async (req, res) => {

        const {
            token,
            user
        } = await auth.login(req.body);

        res.cookie("staytrail", token, {

            ...cookie,

            maxAge: auth.ttl * 1000
        });

        res.status(200).json({
            success: true,
            user
        });
    }
);


// Get logged-in user

exports.me = (req, res) => {

    res.status(200).json({

        success: true,

        user: auth.publicUser(req.user)
    });
};


// Logout

exports.logout = asyncHandler(
    async (req, res) => {

        await auth.logout(req.user);

        res.clearCookie("staytrail", cookie);

        res.status(200).json({

            success: true,

            message: "Signed out on all devices"
        });
    }
);