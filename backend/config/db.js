const path = require("node:path");
const { Sequelize } = require("sequelize");

require("dotenv").config({
    path: path.join(__dirname, "..", ".env"),
    quiet: true
});

const {
    NODE_ENV,
    DB_HOST,
    DB_NAME,
    DB_USER,
    DB_PASSWORD
} = process.env;

const port = Number(process.env.DB_PORT || 3306);

// Validate database configuration
if (!DB_HOST || !DB_NAME || !DB_USER) {
    throw new Error(
        "Set DB_HOST, DB_NAME and DB_USER in backend/.env"
    );
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
        "DB_PORT must be between 1 and 65535"
    );
}

if (NODE_ENV === "production" && !DB_PASSWORD) {
    throw new Error(
        "DB_PASSWORD is required in production"
    );
}

// Allow public key retrieval only for local MySQL
const local =
    DB_HOST === "127.0.0.1" &&
    (NODE_ENV === "development" || NODE_ENV === "test");

// Create Sequelize connection
const sequelize = new Sequelize(
    DB_NAME,
    DB_USER,
    DB_PASSWORD,
    {
        host: DB_HOST,
        port: port,
        dialect: "mysql",

        logging: false,

        dialectOptions: local
            ? {
                allowPublicKeyRetrieval: true
            }
            : {
                ssl: {
                    rejectUnauthorized: true,
                    verifyIdentity: true
                }
            },

        pool: {
            max: 10,
            min: 0,
            acquire: 30000,
            idle: 10000
        }
    }
);

module.exports = sequelize;