const AppError = require("./AppError");

function parseDate(value) {
    if (
        typeof value !== "string" ||
        !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)
    ) {
        throw new AppError("Use YYYY-MM-DD for dates", 400);
    }

    const ms = Date.parse(value + "T00:00:00Z");

    if (
        !Number.isFinite(ms) ||
        new Date(ms).toISOString().slice(0, 10) !== value
    ) {
        throw new AppError("Invalid calendar date", 400);
    }

    return ms;
}

function countNights(checkIn, checkOut) {

    const nights =
        (parseDate(checkOut) - parseDate(checkIn)) / 86400000;

    if (nights < 1) {
        throw new AppError(
            "Check-out must be after check-in",
            400
        );
    }

    return nights;
}

function todayInIndia(now = new Date()) {

    const parts = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(now);

    const date = Object.fromEntries(
        parts.map(p => [p.type, p.value])
    );

    return [date.year, date.month, date.day].join("-");
}

module.exports = {
    countNights,
    todayInIndia
};