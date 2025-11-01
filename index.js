require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const MongoStore = require("connect-mongo");
const patient = require('./routes/patient');
const doctor = require('./routes/doctor');
const userHealth = require('./routes/healthCheck');
const session = require('express-session');

const app = express();
app.use(express.json());

app.use(session({
    secret: "secretkey",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: "mongodb://localhost:27017/diseaseDB" }),
    cookie: { maxAge: 1000 * 60 * 60 }
}));



// const db = require('./mysqlconnect');


mongoose.connect('mongodb://localhost:27017/diseaseDB')
.then((e)=>console.log('Connected to MongoDB'))
// const chatRouter = require('./routes/chat');


const PORT = 9110;







const userRouter = require('./routes/user');
const { userMedicine }=require("./controllers/user")

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.set('view engine', 'ejs');
app.set('views', path.resolve('./views'));


app.use("/",patient);
app.use("/doctor",doctor)
app.use('/user', userRouter);
app.post('/search', userMedicine);
app.use("/", userHealth);



      
      
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});