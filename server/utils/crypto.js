const crypto = require("crypto");

function getEncryptionKey() {
    const raw =
        process.env.ENCRYPTION_KEY ||
        process.env.SESSION_SECRET ||
        "arogyasense-dev-encryption-key-change-in-prod";
    return crypto.createHash("sha256").update(String(raw)).digest();
}

function generateId(prefix = "id") {
    return `${prefix}_${crypto.randomUUID()}`;
}

function encryptText(plainText) {
    if (!plainText) return "";
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([
        cipher.update(String(plainText), "utf8"),
        cipher.final()
    ]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptText(payload) {
    if (!payload) return "";
    const str = String(payload);
    const parts = str.split(":");
    if (parts.length !== 3) {
        return str;
    }
    try {
        const key = getEncryptionKey();
        const iv = Buffer.from(parts[0], "hex");
        const authTag = Buffer.from(parts[1], "hex");
        const encrypted = Buffer.from(parts[2], "hex");
        const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAuthTag(authTag);
        const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
        return decrypted.toString("utf8");
    } catch {
        return "";
    }
}

module.exports = {
    generateId,
    encryptText,
    decryptText
};
