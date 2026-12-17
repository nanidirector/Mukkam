const AppError = require("../utils/AppError");


module.exports = (...roles) => {

    return (req, res, next) => {

        if (!req.user) {

            return next(
                new AppError("Sign in required", 401)
            );
        }

        if (!roles.includes(req.user.role)) {

            return next(
                new AppError("Access denied", 403)
            );
        }

        next();
    };
};