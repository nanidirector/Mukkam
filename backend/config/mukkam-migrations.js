if (process.env.NODE_ENV !== "production") {
    throw new Error(
        "Run this migration on Render in production"
    );
}

const {
    host,
    port,
    database,
    username,
    password,
    dialectOptions
} = require("./db").config;

if (
    !host ||
    !host.endsWith(".db.enzonic.com") ||
    !database ||
    !username ||
    !password
) {
    throw new Error(
        "Check the Mukkam Enzonic connection settings"
    );
}

module.exports = {
    production: {
        dialect: "mysql",
        host,
        port,
        database,
        username,
        password,
        dialectOptions
    }
};