const { once } = require("node:events");

const { sequelize } = require("./models");
const app = require("./app");

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
    try {
        await sequelize.authenticate();

        console.log("MySQL connected successfully");

        const server = app.listen(PORT);

        await once(server, "listening");

        console.log(`Server running on port ${PORT}`);

    } catch (error) {
        console.error("Server startup failed:", error.message);

        await sequelize.close();

        process.exitCode = 1;
    }
}

startServer();