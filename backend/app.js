const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");

const AppError = require("./utils/AppError");
const asyncHandler = require("./utils/asyncHandler");
const errorMiddleware = require("./middleware/errorMiddleware");
const sequelize = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const hotelRoutes = require("./routes/hotelRoutes");

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
    origin: process.env.CLIENT_URL,
    credentials: true
}));

// Body parsing middleware
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true }));

// Cookie parser
app.use(cookieParser());

// Health check
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "StayTrail API is running",
        timestamp: new Date().toISOString()
    });
});

// Database readiness check
app.get("/api/ready", asyncHandler(async (req, res) => {

    await sequelize.authenticate();

    res.status(200).json({
        success: true,
        message: "Database connected successfully"
    });
}));


// Authentication routes

app.use("/api/auth", authRoutes);


// Hotel routes

app.use("/api/hotels", hotelRoutes);


// Handle unknown routes

app.use((req, res, next) => {

    next(new AppError("Route not found", 404));
});


// Global error middleware

app.use(errorMiddleware);

// Handle unknown routes
app.use((req, res, next) => {
    next(new AppError("Route not found", 404));
});

// Global error middleware
app.use(errorMiddleware);

module.exports = app;