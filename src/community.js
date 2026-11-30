import { decryptEmail } from "./passwords.js";

export function createPost(database, authorId, {
  type,
  title,
  location,
  description,
  image,
  isAdmin,
  reviewStatus = isAdmin ? "approved" : "pending",
  itemStatus = "open",
}) {
  const result = database.prepare(`
    INSERT INTO posts (
      author_id, type, title, location, description, image_mime, image_data, review_status, item_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING id
  `).get(
    authorId,
    type,
    title,
    location,
    description,
    image.mime,
    image.data,
    reviewStatus,
    itemStatus,
  );
  return result.id;
}

export function listPosts(database, user) {
  const rows = user.role === "admin"
    ? database.prepare(`
      SELECT p.id, p.author_id, u.email AS author_email, p.type, p.title, p.location,
        p.description, p.review_status, p.item_status, p.created_at
      FROM posts p JOIN users u ON u.id = p.author_id
      ORDER BY p.created_at DESC, p.id DESC
    `).all()
    : database.prepare(`
      SELECT p.id, p.author_id, p.type, p.title, p.location,
        p.description, p.review_status, p.item_status, p.created_at
      FROM posts p JOIN users u ON u.id = p.author_id
      WHERE p.review_status = 'approved' OR p.author_id = ?
      ORDER BY p.created_at DESC, p.id DESC
    `).all(user.id);
  return rows.map((post) => {
    const listedPost = { ...post, image_url: `/api/posts/${post.id}/image` };
    if (user.role === "admin") listedPost.author_email = decryptEmail(post.author_email);
    return listedPost;
  });
}

export function getPostImage(database, id) {
  return database.prepare(
    "SELECT author_id, image_mime, image_data, review_status FROM posts WHERE id = ?",
  ).get(id);
}

export function updatePost(database, id, fields) {
  const imageClause = fields.image
    ? ", image_mime = ?, image_data = ?"
    : "";
  const values = [
    fields.type,
    fields.title,
    fields.location,
    fields.description,
    fields.reviewStatus,
    fields.itemStatus,
  ];
  if (fields.image) values.push(fields.image.mime, fields.image.data);
  values.push(id);
  return database.prepare(`
    UPDATE posts
    SET type = ?, title = ?, location = ?, description = ?,
      review_status = ?, item_status = ?${imageClause}
    WHERE id = ?
    RETURNING id
  `).get(...values);
}

export function deletePost(database, id) {
  return database.prepare("DELETE FROM posts WHERE id = ? RETURNING id").get(id);
}

export function saveProfilePhoto(database, userId, image) {
  return database.prepare(
    "UPDATE users SET avatar_mime = ?, avatar_data = ? WHERE id = ? RETURNING id",
  ).get(image.mime, image.data, userId);
}

export function getProfilePhoto(database, userId) {
  return database.prepare(
    "SELECT avatar_mime, avatar_data FROM users WHERE id = ?",
  ).get(userId);
}
