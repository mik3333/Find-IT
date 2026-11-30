/**
 * Data-access module for the local SQLite database.
 *
 * This file opens the project database, creates the user table, and exposes the
 * read/write helpers used by the authentication layer.
 */
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { decryptEmail, encryptEmail } from "./passwords.js";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const databasePath = resolve(projectRoot, "data", "findit.sqlite");

/**
 * Opens the local SQLite database and ensures the account table exists.
 *
 * @param {string} [path=databasePath] - File path to the SQLite database.
 * @returns {DatabaseSync} The initialized database connection.
 */
export function openDatabase(path = databasePath) {
  mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path);
  initializeDatabase(database);
  return database;
}

/**
 * Creates the users table used for local account storage.
 *
 * @param {DatabaseSync} database - The SQLite database instance.
 */
function initializeDatabase(database) {
  // The local demo stores encrypted values for user email and password data.
  // This keeps the database contents harder to read while still allowing simple
  // local validation and account lookups.
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
      avatar_mime TEXT,
      avatar_data BLOB,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  const columns = database.prepare("PRAGMA table_info(users)").all().map((column) => column.name);
  if (!columns.includes("avatar_mime")) database.exec("ALTER TABLE users ADD COLUMN avatar_mime TEXT");
  if (!columns.includes("avatar_data")) database.exec("ALTER TABLE users ADD COLUMN avatar_data BLOB");
  database.exec(`
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY,
      author_id INTEGER NOT NULL REFERENCES users(id),
      type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
      title TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_mime TEXT NOT NULL,
      image_data BLOB NOT NULL,
      review_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (review_status IN ('pending', 'approved', 'hidden')),
      item_status TEXT NOT NULL DEFAULT 'open'
        CHECK (item_status IN ('open', 'resolved')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

/**
 * Loads a user record by normalized email address.
 *
 * @param {DatabaseSync} database - The SQLite database instance.
 * @param {string} email - Email address to look up.
 * @returns {object | undefined} Matching user row or undefined when not found.
 */
export function findUserByEmail(database, email) {
  const normalizedEmail = typeof email === "string" ? email : "";
  const encryptedEmail = /^[0-9a-f]+$/iu.test(normalizedEmail) ? normalizedEmail : encryptEmail(normalizedEmail);
  return database.prepare(
    "SELECT id, email, password_salt, password_hash, role, avatar_mime FROM users WHERE email = ? OR email = ?",
  ).get(normalizedEmail, encryptedEmail);
}

export function findUserById(database, id) {
  return database.prepare(
    "SELECT id, email, role, avatar_mime FROM users WHERE id = ?",
  ).get(id);
}

export function listUsers(database) {
  return database.prepare(
    "SELECT id, email, role, avatar_mime FROM users ORDER BY id",
  ).all().map((user) => ({ ...user, email: decryptEmail(user.email) }));
}

export function promoteUser(database, id) {
  return database.prepare(
    "UPDATE users SET role = 'admin' WHERE id = ? AND role = 'user' RETURNING id, email, role",
  ).get(id);
}

/**
 * Inserts a new user into the local accounts table.
 *
 * @param {DatabaseSync} database - The SQLite database instance.
 * @param {object} user - User data to insert.
 * @param {string} user.email - User email address.
 * @param {string} user.passwordSalt - Demo password salt field.
 * @param {string} user.passwordHash - Demo password value for the user.
 * @param {string} [user.role='user'] - Role for the account.
 * @returns {object | undefined} The inserted user record, or undefined if a duplicate email was rejected.
 */
export function insertUser(database, { email, passwordSalt, passwordHash, role = "user" }) {
  return database.prepare(`
    INSERT INTO users (email, password_salt, password_hash, role)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO NOTHING
    RETURNING id, email, role
  `).get(email, passwordSalt, passwordHash, role);
}
