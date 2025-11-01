const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const MedicalHistory = require("../models/MedicalHistory");

const app = express();

// Connect to MongoDB
mongoose.connect("mongodb://localhost:27017/diseaseDB", {
    useNewUrlParser: true,
    useUnifiedTopology: true
}).then(() => console.log("Connected to MongoDB"))
  .catch(err => console.error("MongoDB connection error:", err));

// Middleware
app.use(session({
    secret: "secretkey",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: "mongodb://localhost:27017/diseaseDB" }),
    cookie: { maxAge: 1000 * 60 * 60 }
}));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static("public"));
app.set("view engine", "ejs");

// 📝 Signup Route (Auto-generate `user_id`)
app.post("/signup", async (req, res) => {
    const { username, email, password } = req.body;

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        // Ensure `lastUser.user_id` is a valid number
        const lastUser = await User.findOne().sort({ user_id: -1 });
        const lastUserId = lastUser && !isNaN(lastUser.user_id) ? lastUser.user_id : 0;
        const newUserId = lastUserId + 1;

        const newUser = new User({ user_id: newUserId, username, email, password: hashedPassword });
        await newUser.save();

        res.redirect("/login");
    } catch (error) {
        console.error("Signup error:", error); // Log the error
        res.status(500).send("Signup failed");
    }
});

// 🔑 Login Route
app.post("/login", async (req, res) => {
    const { username, password } = req.body;

    try {
        const user = await User.findOne({ username });

        if (user && await bcrypt.compare(password, user.password)) {
            req.session.user = user;  // Store full user object in session
            req.session.user_id = user.user_id;
            res.render("home", { username: user.username });
        } else {
            res.send("Invalid credentials");
        }
    } catch (error) {
        res.status(500).send("Login failed");
    }
});




app.post("/save-history", async (req, res) => {
    if (!req.session.user_id) return res.status(401).send("Unauthorized");

    const { disease_name, diagnosis_date, treatment, status } = req.body;

    try {
        const newHistory = new MedicalHistory({
            user_id: req.session.user_id, 
            disease_name,
            diagnosis_date: new Date(diagnosis_date),
            treatment,
            status
        });

        await newHistory.save();
        res.json({ message: "Medical history saved successfully!" });
    } catch (error) {
        res.status(500).json({ error: "Failed to save medical history" });
    }
});

// 🔓 Logout Route
app.get("/logout", (req, res) => {
    req.session.destroy(() => {
        res.redirect("/login");
    });
});

app.get("/save-location", (req, res) => res.render("notification"));

app.post("/save-location", (req, res) => {
    const { latitude, longitude, village, state, country } = req.body;
    console.log("User location:", village, state, country, "(", latitude, ",", longitude, ")");
  
    // Store this in DB if needed
    res.status(200).send("Location with name saved");
  });
  
  

// Routes for login and signup pages
app.get("/login", (req, res) => res.render("login"));
app.get("/signup", (req, res) => res.render("signup"));


module.exports = app;