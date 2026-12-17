const auth = require("../services/authService");

const asyncHandler = require("../utils/asyncHandler");


module.exports = asyncHandler(
    async (req, res, next) => {

        const token = req.cookies?.staytrail;

        req.user = await auth.currentUser(token);

        next();
    }
);