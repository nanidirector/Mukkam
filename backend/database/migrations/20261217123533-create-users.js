"use strict";

module.exports = {
    async up(queryInterface, Sequelize) {

        await queryInterface.createTable("users", {

            id: {
                type: Sequelize.INTEGER.UNSIGNED,
                autoIncrement: true,
                primaryKey: true,
                allowNull: false
            },

            name: {
                type: Sequelize.STRING(100),
                allowNull: false
            },

            email: {
                type: Sequelize.STRING(254),
                allowNull: false,
                unique: true
            },

            password_hash: {
                type: Sequelize.STRING(255),
                allowNull: false
            },

            phone: {
                type: Sequelize.STRING(20),
                allowNull: true
            },

            role: {
                type: Sequelize.ENUM(
                    "customer",
                    "owner",
                    "admin"
                ),
                allowNull: false,
                defaultValue: "customer"
            },

            is_active: {
                type: Sequelize.BOOLEAN,
                allowNull: false,
                defaultValue: true
            },

            created_at: {
                type: Sequelize.DATE,
                allowNull: false
            },

            updated_at: {
                type: Sequelize.DATE,
                allowNull: false
            }
        });
    },

    async down(queryInterface, Sequelize) {

        await queryInterface.dropTable("users");

    }
};