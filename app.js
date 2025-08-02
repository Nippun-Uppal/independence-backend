const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const path = require("path");

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(bodyParser.json());
app.use(express.static("admin"));
app.use(session({
  secret: "super_secret_microevent_key", // Change this!
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false, maxAge: 2 * 3600 * 1000 } // 2 hours
}));

const SETTINGS_FILE = "./settings.json";
const USERS_FILE = "./users.json";
const ADMIN_FILE = "./admin.json";

// --- Helper Functions ---
function readJSON(file, fallback = {}) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// --- Auto-create users.json ---
if (!fs.existsSync(USERS_FILE)) writeJSON(USERS_FILE, []);
if (!fs.existsSync(SETTINGS_FILE)) writeJSON(SETTINGS_FILE, {
  probabilities: { chakra: 0.07, tricolor: 0.18 },
  messages: {
    chakra: "Congratulations! You found the Chakra and won the Grand Prize!",
    tricolor: "Awesome! You collected all three colors. You win a Special Gift!",
    tryagain: "Try again! You didn't find the Chakra or all three colors."
  }
});
if (!fs.existsSync(ADMIN_FILE)) writeJSON(ADMIN_FILE, {
  username: "admin",
  passwordHash: bcrypt.hashSync("admin", 10)
});

// --- Auth middleware ---
function isAuthenticated(req, res, next) {
  if (req.session && req.session.user === readJSON(ADMIN_FILE).username) return next();
  res.status(401).json({ error: "Unauthorized" });
}

// --- Login API ---
app.post("/api/admin/login", (req, res) => {
  const { username, password } = req.body;
  const admin = readJSON(ADMIN_FILE);
  if (
    username === admin.username &&
    bcrypt.compareSync(password, admin.passwordHash)
  ) {
    req.session.user = admin.username;
    return res.json({ success: true, username: admin.username });
  }
  res.status(401).json({ error: "Invalid credentials" });
});

// --- Change Password (admin only) ---
app.post("/api/admin/change-password", isAuthenticated, (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 5)
    return res.status(400).json({ error: "Password too short" });
  const admin = readJSON(ADMIN_FILE);
  admin.passwordHash = bcrypt.hashSync(newPassword, 10);
  writeJSON(ADMIN_FILE, admin);
  res.json({ success: true });
});

// --- Admin: Get Settings ---
app.get("/api/admin/settings", isAuthenticated, (req, res) => {
  res.json(readJSON(SETTINGS_FILE));
});

// --- Admin: Update Settings ---
app.post("/api/admin/settings", isAuthenticated, (req, res) => {
  if (req.body && req.body.messages && req.body.probabilities) {
    writeJSON(SETTINGS_FILE, req.body);
    res.json({ success: true });
  } else {
    res.status(400).json({ error: "Missing fields (messages, probabilities)" });
  }
});

// --- Admin: Get Users Data ---
app.get("/api/admin/users", isAuthenticated, (req, res) => {
  res.json(readJSON(USERS_FILE, []));
});

// --- Home: Serve admin panel ---
app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "admin", "admin.html"));
});

// --- Play: Use probabilities (public) ---
app.post("/api/play", (req, res) => {
  const settings = readJSON(SETTINGS_FILE);
  const rnd = Math.random();
  if (rnd < settings.probabilities.chakra) {
    return res.json({ result: "chakra" });
  } else if (rnd < settings.probabilities.chakra + settings.probabilities.tricolor) {
    return res.json({ result: "tricolor" });
  }
  const colors = ["saffron", "white", "green"];
  res.json({ result: colors[Math.floor(Math.random() * colors.length)] });
});

// --- User Data Save (add later in frontend) ---
app.post("/api/submit-user", (req, res) => {
  const users = readJSON(USERS_FILE, []);
  users.push(req.body);
  writeJSON(USERS_FILE, users);
  res.json({ success: true });
});

// --- Logout ---
app.post("/api/admin/logout", (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// --- Home ---
app.get("/", (req, res) => res.send("Independence Day Microevent Backend is running!"));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
