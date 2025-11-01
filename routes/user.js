const express = require('express');
const router = express.Router();
const {history, userDisease, userMedicine } = require('../controllers/user');
const MedicalHistory = require('../models/MedicalHistory');
const MedicalCamp = require("../models/MedicalCamp");
const Notification = require("../models/Notification");



router.get("/home", (req, res) => {
  return res.render('home');
});

router.get("/sympCker", (req, res) => {
  return res.render('sympCker',{ result: null });
});



// await Notification.create({
//   title: "Bird Flu Alert",
//   message: "Bird flu cases reported in your area. Avoid contact with birds.",
// });

router.get('/notifications', async (req, res) => {
    try {
      const notifications = await Notification.find();
      res.json(notifications);
    } catch (err) {
      res.status(500).send('Error fetching notifications');
    }
  });


  router.post("/add-notification", async (req, res) => {
    const { title, message } = req.body;

    try {
        const newNotification = new Notification({
            title,
            message
        });

        await newNotification.save();
        res.json({ message: "Notification added successfully!", notification: newNotification });
    } catch (error) {
        res.status(500).json({ error: "Failed to add notification" });
    }
});



router.get("/camp", async (req, res) => {
    try {
        const camps = await MedicalCamp.find().sort({ date: 1 });
        res.render("camp", { camps });
    } catch (error) {
        res.status(500).send("Error fetching camp details");
    }
});




router.get('/tablet', (req, res) => {
  res.render('tablet', { medicine: null, error: null });
});

//33333333333333333333333333333333333333333333333333333333333333333333333333333333333
// router.use("/", disease_finder);
     //33333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333

// router.get("/history", (req, res) => {
//     if (!req.session.user_id) return res.redirect("/login");
//     const username = req.session.username 
//     res.render("history", {username});
// });

router.get("/history", async (req, res) => {
  if (!req.session.user_id) return res.redirect("/login");

  const username = req.session.username;
  const user_id = req.session.user_id;

  try {
      const history = await MedicalHistory.find({ user_id });
      const hasMedicalHistory = history.length > 0;

      res.render("history", { username, hasMedicalHistory, history });
  } catch (error) {
      console.error("Error fetching medical history:", error);
      res.status(500).send("Server error");
  }
});





router.post("/save-history", async (req, res) => {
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


router.post("/diseases", userDisease);




module.exports = router;
