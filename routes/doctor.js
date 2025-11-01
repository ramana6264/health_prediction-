const express = require("express");
const bcrypt = require("bcryptjs");
const Doctor = require("../models/doctor");
const MedicalCamp = require("../models/MedicalCamp");

const router = express.Router();

router.get("/signup", (req, res) => {
    res.render("doctorSignup");
})


router.get("/login", (req, res) => {
    res.render("doctorLogin");
})

// 📝 Doctor Signup
router.post("/signup", async (req, res) => {
    const { name, email, password } = req.body;

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const lastDoctor = await Doctor.findOne().sort({ doctor_id: -1 });
        const newDoctorId = lastDoctor ? lastDoctor.doctor_id + 1 : 1;

        const newDoctor = new Doctor({ doctor_id: newDoctorId, name, email, password: hashedPassword });
        await newDoctor.save();

        res.redirect("/doctor/login");
    } catch (error) {
        res.status(500).send("Signup failed");
    }
});


// 🔑 Doctor Login
router.post("/login", async (req, res) => {
    const { email, password } = req.body;

    try {
        const doctor = await Doctor.findOne({ email });

        if (doctor && await bcrypt.compare(password, doctor.password)) {
            req.session.doctor_id = doctor.doctor_id;
            req.session.doctor_name = doctor.name;
            res.redirect("/doctor/post-camp");
        } else {
            res.send("Invalid credentials");
        }
    } catch (error) {
        res.status(500).send("Login failed");
    }
});

router.get("/post-camp", (req, res) => {
    if (!req.session.doctor_id) return res.redirect("/doctor/login");
    res.render("postCamp");
});


// 🔹 Doctor Post Medical Camp
router.post("/post-camp", async (req, res) => {
    if (!req.session.doctor_id) return res.status(401).send("Unauthorized");

    const { date, time, location } = req.body;

    try {
        const lastCamp = await MedicalCamp.findOne().sort({ camp_id: -1 });
        const newCampId = lastCamp ? lastCamp.camp_id + 1 : 1;

        const newCamp = new MedicalCamp({
            camp_id: newCampId,
            doctor_id: req.session.doctor_id,
            date,
            time,
            location
        });

        await newCamp.save();
        res.redirect("/doctor/post-camp");
    } catch (error) {
        res.status(500).send("Failed to post camp details");
    }
});

// 🔓 Doctor Logout
router.get("/logout", (req, res) => {
    req.session.destroy(() => {
        res.redirect("/doctor/login");
    });
});

module.exports = router;
