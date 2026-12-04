require("dotenv").config();
const path = require("path");
const express = require("express");
const session = require("express-session");

const { getDb } = require("./db/database");
const authRoutes = require("./routes/auth");
const assessmentRoutes = require("./routes/assessments");
const recordsRoutes = require("./routes/records");
const recoveryRoutes = require("./routes/recovery");
const chatRoutes = require("./routes/chat");
const medicationsRoutes = require("./routes/medications");

function createApp() {
    // Initialize database & demo account on startup
    getDb();

    const app = express();
    if (process.env.NODE_ENV === "production") {
        app.set("trust proxy", 1);
    }
    app.use(express.json({ limit: "15mb" }));
    app.use(express.urlencoded({ extended: true, limit: "15mb" }));

    app.use(
        session({
            name: "arogyasense.sid",
            secret: process.env.SESSION_SECRET || "arogyasense-dev-secret-change-me",
            resave: false,
            saveUninitialized: false,
            cookie: {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "lax",
                maxAge: 1000 * 60 * 60 * 24 * 7
            }
        })
    );

    app.get("/api/health", (req, res) => {
        res.json({
            status: "ok",
            service: "ArogyaSense AI Clinical Assistant",
            timestamp: new Date().toISOString()
        });
    });

    app.use("/api/auth", authRoutes);
    app.use("/api/assessments", assessmentRoutes);
    app.use("/api", recordsRoutes);
    app.use("/api/recovery", recoveryRoutes);
    app.use("/api/medications", medicationsRoutes);
    app.use("/api", chatRoutes);

    const distPath = path.join(__dirname, "..", "frontend", "dist");
    app.use(express.static(distPath));

    app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api")) {
            return res.status(404).json({ error: "API route not found." });
        }
        res.sendFile(path.join(distPath, "index.html"), (err) => {
            if (err && !res.headersSent) {
                res.status(503).json({
                    error: "Frontend bundle not built yet. Run npm run build first."
                });
            }
        });
    });

    return app;
}

if (require.main === module) {
    const PORT = process.env.PORT || 9110;
    const app = createApp();
    app.listen(PORT, () => {
        console.log(`ArogyaSense AI Healthcare Assistant running on http://localhost:${PORT}`);
    });
}

module.exports = { createApp };
