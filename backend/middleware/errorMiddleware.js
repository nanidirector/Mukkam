const AppError = require("../utils/AppError");

const errorMiddleware = (err, req, res, next) => {

    if (res.headersSent) {
        return next(err);
    }

    let statusCode = 500;
    let message = "Internal server error";

    // Custom application errors
    if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
    }

    // Invalid JSON request body
    else if (err.type === "entity.parse.failed") {
        statusCode = 400;
        message = "Invalid JSON format";
    }

    // Request body exceeds allowed size
    else if (err.type === "entity.too.large") {
        statusCode = 413;
        message = "Request body too large";
    }

    // Sequelize validation errors
    else if (err.name === "SequelizeValidationError") {
        statusCode = 400;
        message = "Invalid input data";
    }

    // Duplicate database records
    else if (err.name === "SequelizeUniqueConstraintError") {
        statusCode = 409;
        message = "Record already exists";
    }

    // Database connection errors
    else if (
        err.name === "SequelizeConnectionError" ||
        err.name === "SequelizeConnectionRefusedError" ||
        err.name === "SequelizeConnectionAcquireTimeoutError"
    ) {
        statusCode = 503;
        message = "Database temporarily unavailable";
    }

    // Server-side error logging
    if (statusCode >= 500) {
        console.error({
            name: err.name,
            method: req.method,
            path: req.path,
            statusCode
        });
    }

    return res.status(statusCode).json({
        success: false,
        message
    });
};

module.exports = errorMiddleware;