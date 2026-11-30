/**
 * Server entry point for the FIND IT demo application.
 *
 * This module starts the HTTP server, backs the account API with SQLite, keeps
 * short-lived sign-in sessions in memory, and serves the static pages and client
 * scripts used by the browser.
 */
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AuthError, authenticateUser, registerUser } from "./src/auth.js";
import {
  findUserByEmail,
  findUserById,
  insertUser,
  listUsers,
  openDatabase,
  promoteUser,
} from "./src/database.js";
import {
  addPostComment,
  createPost,
  deletePost,
  getPostDetails,
  getPostImage,
  getProfilePhoto,
  listPosts,
  saveProfilePhoto,
  togglePostUpvote,
  updatePost,
} from "./src/community.js";
import { decryptEmail, hashPassword } from "./src/passwords.js";

const port = Number(process.env.PORT || 3000);
const maxImageBytes = 3 * 1024 * 1024;
const maxJsonBytes = 22_000_000;
const projectRoot = resolve(fileURLToPath(new URL(".", import.meta.url)));
// Accounts stay in SQLite; short-lived sign-in sessions live in server memory.
const database = openDatabase();
const sessions = new Map();
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const staticFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/home.html", ["home.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/home.js", ["home.js", "text/javascript; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/assets/find-it-logo.png", ["assets/find-it-logo.png", "image/png"]],
  ["/shared/password-policy.js", ["shared/password-policy.js", "text/javascript; charset=utf-8"]],
]);

/**
 * Populates the database with a couple of demo accounts when they do not exist.
 */
async function seedDemoAccounts() {
  const demoAccounts = [
    { email: "admin@findit.test", password: "FindIT-admin-2026", role: "admin" },
    { email: "user@findit.test", password: "FindIT-user-2026", role: "user" },
  ];

  for (const account of demoAccounts) {
    if (findUserByEmail(database, account.email)) continue;
    const { salt, hash } = await hashPassword(account.password);
    insertUser(database, {
      email: account.email,
      passwordSalt: salt,
      passwordHash: hash,
      role: account.role,
    });
  }
}

/**
 * Sends a JSON response with a consistent content type and no-store headers.
 *
 * @param {import("node:http").ServerResponse} response - HTTP response object.
 * @param {number} statusCode - HTTP status code to send.
 * @param {object} body - JSON-serializable payload.
 * @param {Record<string, string>} [headers={}] - Extra response headers.
 */
function sendJson(response, statusCode, body, headers = {}) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

/**
 * Parses a JSON request body and validates the maximum payload size.
 *
 * @param {import("node:http").IncomingMessage} request - HTTP request object.
 * @returns {Promise<object>} Parsed JSON body.
 */
function readJson(request, maxBytes = maxJsonBytes) {
  return new Promise((resolveBody, reject) => {
    let body = "";
    let tooLarge = false;
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      if (tooLarge) return;
      if (Buffer.byteLength(body) + Buffer.byteLength(chunk) > maxBytes) {
        tooLarge = true;
        reject(new AuthError("Request is too large.", 413));
        return;
      }
      body += chunk;
    });
    request.on("end", () => {
      if (tooLarge) return;
      try {
        resolveBody(JSON.parse(body));
      } catch {
        reject(new AuthError("Request must contain valid JSON.", 400));
      }
    });
    request.on("error", reject);
  });
}

/**
 * Builds the browser cookie value used for session tracking.
 *
 * @param {string} token - Random session token.
 * @param {number} maxAge - Cookie lifetime in seconds.
 * @returns {string} Set-Cookie header value.
 */
function sessionCookie(token, maxAge) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `findit.session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

/**
 * Retrieves the current signed-in session from the request cookie.
 *
 * @param {import("node:http").IncomingMessage} request - HTTP request object.
 * @returns {{ token: string, user: object, expiresAt: number } | null} Matching session record or null.
 */
function getSession(request) {
  const cookie = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("findit.session="));
  if (!cookie) return null;

  const token = cookie.slice("findit.session=".length);
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  const account = findUserById(database, session.userId);
  if (!account) {
    sessions.delete(token);
    return null;
  }
  return {
    token,
    user: {
      id: account.id,
      email: decryptEmail(account.email),
      role: account.role,
      avatar_url: account.avatar_mime ? `/api/users/${account.id}/avatar` : null,
    },
    expiresAt: session.expiresAt,
  };
}

/**
 * Creates a fresh signed-in session and cleans out expired tokens.
 *
 * @param {{ id: number, email: string, role: string }} user - Authenticated user.
 * @returns {string} Random session token.
 */
function startSession(user) {
  const now = Date.now();
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }

  const token = randomBytes(32).toString("hex");
  sessions.set(token, {
    userId: user.id,
    expiresAt: now + sessionLifetime,
  });
  return token;
}

function requireSession(request) {
  const session = getSession(request);
  if (!session) throw new AuthError("Please log in to continue.", 401);
  return session;
}

function requireAdmin(request) {
  const session = requireSession(request);
  if (session.user.role !== "admin") throw new AuthError("Admin access is required.", 403);
  return session;
}

function parseImage(dataUrl) {
  const match = typeof dataUrl === "string"
    ? /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/u.exec(dataUrl)
    : null;
  if (!match) {
    throw new AuthError("Choose a PNG, JPEG, or WebP image.", 400);
  }
  const data = Buffer.from(match[2], "base64");
  if (!data.length || data.length > maxImageBytes || data.toString("base64") !== match[2]) {
    throw new AuthError("Images must be smaller than 3 MB.", 413);
  }
  const validSignature = match[1] === "image/png"
    ? data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : match[1] === "image/jpeg"
      ? data.length >= 3 && data[0] === 255 && data[1] === 216 && data[2] === 255
      : data.length >= 12 &&
        data.toString("ascii", 0, 4) === "RIFF" &&
        data.toString("ascii", 8, 12) === "WEBP";
  if (!validSignature) throw new AuthError("The image file does not match its format.", 400);
  return { mime: match[1], data };
}

function parsePostImages(body, required = true) {
  if (body.images === undefined && body.image === undefined) {
    if (required) throw new AuthError("Attach at least one photo.", 400);
    return null;
  }
  const dataUrls = Array.isArray(body.images)
    ? body.images
    : body.images === undefined && body.image
      ? [body.image]
      : null;
  if (!dataUrls || dataUrls.length < 1 || dataUrls.length > 5) {
    throw new AuthError("Choose between one and five photos.", 400);
  }
  return dataUrls.map(parseImage);
}

function validatePostFields(body) {
  if (
    !body ||
    !["lost", "found"].includes(body.type) ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 80 ||
    typeof body.location !== "string" ||
    !body.location.trim() ||
    body.location.trim().length > 100 ||
    typeof body.description !== "string" ||
    body.description.length > 1000
  ) {
    throw new AuthError("Enter an item name and location, and check the description.", 400);
  }
  return {
    type: body.type,
    title: body.title.trim(),
    location: body.location.trim(),
    description: body.description.trim(),
  };
}

/**
 * Serves a static file for the app shell and client scripts.
 *
 * @param {string} pathname - Requested URL path.
 * @param {import("node:http").ServerResponse} response - HTTP response object.
 * @returns {Promise<boolean>} True when a file was served, otherwise false.
 */
async function serveStatic(pathname, response) {
  const file = staticFiles.get(pathname);
  if (!file) return false;

  const content = await readFile(resolve(projectRoot, file[0]));
  response.writeHead(200, {
    "Content-Type": file[1],
    "X-Content-Type-Options": "nosniff",
  });
  response.end(content);
  return true;
}

/**
 * Routes all incoming HTTP requests for login, session checks, and static pages.
 *
 * @param {import("node:http").IncomingMessage} request - HTTP request object.
 * @param {import("node:http").ServerResponse} response - HTTP response object.
 */
async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const { pathname } = url;

  if (request.method === "POST" && (pathname === "/api/register" || pathname === "/api/login")) {
    const body = await readJson(request);
    if (
      !body ||
      typeof body.email !== "string" ||
      typeof body.password !== "string" ||
      body.email.length > 254 ||
      body.password.length > 1024
    ) {
      throw new AuthError("Enter an email address and password.", 400);
    }

    const user = pathname === "/api/register"
      ? await registerUser(database, body.email, body.password)
      : await authenticateUser(database, body.email, body.password);
    const token = startSession(user);
    sendJson(response, pathname === "/api/register" ? 201 : 200, { user }, {
      "Set-Cookie": sessionCookie(token, sessionLifetime / 1000),
    });
    return;
  }

  if (pathname === "/api/session" && request.method === "GET") {
    sendJson(response, 200, { user: requireSession(request).user });
    return;
  }

  if (pathname === "/api/posts" && request.method === "GET") {
    const session = requireSession(request);
    sendJson(response, 200, { posts: listPosts(database, session.user) });
    return;
  }

  if (pathname === "/api/posts" && request.method === "POST") {
    const session = requireSession(request);
    const body = await readJson(request);
    const fields = validatePostFields(body);
    if (typeof body.description !== "string" || body.description.length > 1000) {
      throw new AuthError("Keep the description under 1,000 characters.", 400);
    }
    const images = parsePostImages(body);
    const isAdmin = session.user.role === "admin";
    const reviewStatus = isAdmin ? body.reviewStatus ?? "approved" : "pending";
    const itemStatus = isAdmin ? body.itemStatus ?? "open" : "open";
    if (
      !["pending", "approved", "hidden"].includes(reviewStatus) ||
      !["open", "resolved"].includes(itemStatus)
    ) {
      throw new AuthError("Choose valid review and item statuses.", 400);
    }
    const id = createPost(database, session.user.id, {
      ...fields,
      description: fields.description,
      images,
      isAdmin,
      reviewStatus,
      itemStatus,
    });
    sendJson(response, 201, { id });
    return;
  }

  const postDetailsMatch = /^\/api\/posts\/(\d+)$/u.exec(pathname);
  if (postDetailsMatch && request.method === "GET") {
    const session = requireSession(request);
    const details = getPostDetails(database, Number(postDetailsMatch[1]), session.user);
    if (!details) throw new AuthError("Post not found.", 404);
    sendJson(response, 200, details);
    return;
  }

  const postImageMatch = /^\/api\/posts\/(\d+)\/image$/u.exec(pathname);
  const postGalleryImageMatch = /^\/api\/posts\/(\d+)\/images\/(\d+)$/u.exec(pathname);
  if ((postImageMatch || postGalleryImageMatch) && request.method === "GET") {
    const session = requireSession(request);
    const postId = Number(postImageMatch ? postImageMatch[1] : postGalleryImageMatch[1]);
    const imageIndex = postImageMatch ? 0 : Number(postGalleryImageMatch[2]);
    const post = imageIndex <= 4 ? getPostImage(database, postId, imageIndex) : undefined;
    if (
      !post ||
      (session.user.role !== "admin" &&
        post.review_status !== "approved" &&
        post.author_id !== session.user.id)
    ) {
      throw new AuthError("Image not found.", 404);
    }
    response.writeHead(200, {
      "Content-Type": post.image_mime,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(post.image_data);
    return;
  }

  const postInteractionMatch = /^\/api\/posts\/(\d+)\/(upvote|comments)$/u.exec(pathname);
  if (postInteractionMatch && request.method === "POST") {
    const session = requireSession(request);
    const postId = Number(postInteractionMatch[1]);
    if (postInteractionMatch[2] === "upvote") {
      const result = togglePostUpvote(database, postId, session.user.id);
      if (!result) throw new AuthError("Only published posts can be upvoted.", 403);
      sendJson(response, 200, result);
      return;
    }

    const body = await readJson(request);
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text || text.length > 1000) {
      throw new AuthError("Enter a comment of up to 1,000 characters.", 400);
    }
    const comment = addPostComment(database, postId, session.user.id, text);
    if (!comment) throw new AuthError("Only published posts can be commented on.", 403);
    sendJson(response, 201, {
      comment: { ...comment, author_label: "You" },
    });
    return;
  }

  const postMatch = /^\/api\/posts\/(\d+)$/u.exec(pathname);
  if (postMatch && request.method === "PATCH") {
    requireAdmin(request);
    const body = await readJson(request);
    const fields = validatePostFields(body);
    if (
      !["pending", "approved", "hidden"].includes(body.reviewStatus) ||
      !["open", "resolved"].includes(body.itemStatus) ||
      typeof body.description !== "string" ||
      body.description.length > 1000
    ) {
      throw new AuthError("Choose valid review and item statuses.", 400);
    }
    const images = parsePostImages(body, false);
    if (!updatePost(database, Number(postMatch[1]), {
      ...fields,
      description: fields.description.trim(),
      reviewStatus: body.reviewStatus,
      itemStatus: body.itemStatus,
      images,
    })) {
      throw new AuthError("Post not found.", 404);
    }
    sendJson(response, 200, { ok: true });
    return;
  }

  if (postMatch && request.method === "DELETE") {
    requireAdmin(request);
    if (!deletePost(database, Number(postMatch[1]))) throw new AuthError("Post not found.", 404);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (pathname === "/api/profile/photo" && request.method === "PUT") {
    const session = requireSession(request);
    const body = await readJson(request);
    if (!body || typeof body.image !== "string") {
      throw new AuthError("Choose a profile picture.", 400);
    }
    saveProfilePhoto(database, session.user.id, parseImage(body.image));
    sendJson(response, 200, { avatar_url: `/api/users/${session.user.id}/avatar` });
    return;
  }

  const avatarMatch = /^\/api\/users\/(\d+)\/avatar$/u.exec(pathname);
  if (avatarMatch && request.method === "GET") {
    const session = requireSession(request);
    const userId = Number(avatarMatch[1]);
    if (session.user.role !== "admin" && session.user.id !== userId) {
      throw new AuthError("Image not found.", 404);
    }
    const photo = getProfilePhoto(database, userId);
    if (!photo?.avatar_data) throw new AuthError("Image not found.", 404);
    response.writeHead(200, {
      "Content-Type": photo.avatar_mime,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(photo.avatar_data);
    return;
  }

  if (pathname === "/api/admin/users" && request.method === "GET") {
    requireAdmin(request);
    sendJson(response, 200, { users: listUsers(database) });
    return;
  }

  const promoteMatch = /^\/api\/admin\/users\/(\d+)\/promote$/u.exec(pathname);
  if (promoteMatch && request.method === "POST") {
    requireAdmin(request);
    const user = promoteUser(database, Number(promoteMatch[1]));
    if (!user) throw new AuthError("User not found or already an admin.", 404);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (pathname === "/api/logout" && request.method === "POST") {
    const session = getSession(request);
    if (session) sessions.delete(session.token);
    sendJson(response, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
    return;
  }

  if (request.method === "GET" && await serveStatic(pathname, response)) return;
  sendJson(response, 404, { error: "Page not found." });
}

await seedDemoAccounts();

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    if (error instanceof AuthError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }
    console.error("Request failed.", error);
    sendJson(response, 500, { error: "Something went wrong. Please try again." });
  });
});

server.listen(port, () => {
  console.log(`FIND IT is running at http://localhost:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => {
      database.close();
      process.exit(0);
    });
  });
}
