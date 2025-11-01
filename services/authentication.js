const Jwt= require("jsonwebtoken");

const secret = "health@123";

function createTokenForUser(user){
    const payload = {
        userId: user._id,
        email: user.email,
        ptofileImageUrl: user.profileImageUrl,
        role: user.role,
    };
    const token = Jwt.sign(payload, secret);
    return token;
};

function validateToken(token){
    const payload = Jwt.verify(token, secret);
    return payload;
};

module.exports = {
    createTokenForUser,
    validateToken,
};