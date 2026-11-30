import { decryptEmail } from "./passwords.js";

export function createPost(database, authorId, {
  type,
  title,
  location,
  description,
  image,
  images,
  isAdmin,
  reviewStatus = isAdmin ? "approved" : "pending",
  itemStatus = "open",
}) {
  const postImages = normalizeImages(images ?? (image ? [image] : null));
  database.exec("BEGIN IMMEDIATE");
  try {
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
      postImages[0].mime,
      postImages[0].data,
      reviewStatus,
      itemStatus,
    );
    saveAdditionalImages(database, result.id, postImages);
    database.exec("COMMIT");
    return result.id;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function listPosts(database, user) {
  const rows = user.role === "admin"
    ? database.prepare(`
      SELECT p.id, p.author_id, u.email AS author_email, p.type, p.title, p.location,
        p.description, p.review_status, p.item_status, p.created_at,
        (SELECT COUNT(*) FROM post_images i WHERE i.post_id = p.id) + 1 AS image_count,
        (SELECT COUNT(*) FROM post_upvotes v WHERE v.post_id = p.id) AS upvote_count,
        EXISTS (SELECT 1 FROM post_upvotes v WHERE v.post_id = p.id AND v.user_id = ?) AS viewer_upvoted,
        (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id) AS comment_count
      FROM posts p JOIN users u ON u.id = p.author_id
      ORDER BY p.created_at DESC, p.id DESC
    `).all(user.id)
    : database.prepare(`
      SELECT p.id, p.author_id, p.type, p.title, p.location,
        p.description, p.review_status, p.item_status, p.created_at,
        (SELECT COUNT(*) FROM post_images i WHERE i.post_id = p.id) + 1 AS image_count,
        (SELECT COUNT(*) FROM post_upvotes v WHERE v.post_id = p.id) AS upvote_count,
        EXISTS (SELECT 1 FROM post_upvotes v WHERE v.post_id = p.id AND v.user_id = ?) AS viewer_upvoted,
        (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id) AS comment_count
      FROM posts p JOIN users u ON u.id = p.author_id
      WHERE p.review_status = 'approved' OR p.author_id = ?
      ORDER BY p.created_at DESC, p.id DESC
    `).all(user.id, ...(user.role === "admin" ? [] : [user.id]));
  return rows.map((post) => {
    const listedPost = {
      ...post,
      viewer_upvoted: Boolean(post.viewer_upvoted),
      image_url: `/api/posts/${post.id}/image`,
    };
    if (user.role === "admin") listedPost.author_email = decryptEmail(post.author_email);
    return listedPost;
  });
}

function normalizeImages(images) {
  if (
    !Array.isArray(images) ||
    images.length < 1 ||
    images.length > 5 ||
    images.some((image) => !image || typeof image.mime !== "string" || !Buffer.isBuffer(image.data))
  ) {
    throw new TypeError("A post must have between one and five valid images.");
  }
  return images;
}

function saveAdditionalImages(database, postId, images) {
  database.prepare("DELETE FROM post_images WHERE post_id = ?").run(postId);
  const insertImage = database.prepare(
    "INSERT INTO post_images (post_id, position, image_mime, image_data) VALUES (?, ?, ?, ?)",
  );
  for (const [index, image] of images.slice(1).entries()) {
    insertImage.run(postId, index + 1, image.mime, image.data);
  }
}

export function getPostImage(database, id, index = 0) {
  if (index === 0) {
    return database.prepare(
      "SELECT author_id, image_mime, image_data, review_status FROM posts WHERE id = ?",
    ).get(id);
  }
  return database.prepare(`
    SELECT p.author_id, i.image_mime, i.image_data, p.review_status
    FROM posts p JOIN post_images i ON i.post_id = p.id
    WHERE p.id = ? AND i.position = ?
  `).get(id, index);
}

export function getPostDetails(database, id, user) {
  const post = listPosts(database, user).find((listedPost) => listedPost.id === id);
  if (!post) return undefined;
  const images = Array.from({ length: post.image_count }, (_, index) =>
    index === 0 ? `/api/posts/${id}/image` : `/api/posts/${id}/images/${index}`,
  );
  const comments = post.review_status === "approved"
    ? database.prepare(`
      SELECT id, author_id, body, created_at
      FROM post_comments
      WHERE post_id = ?
      ORDER BY created_at, id
    `).all(id).map((comment) => ({
      ...comment,
      author_label: comment.author_id === user.id ? "You" : "Community member",
    }))
    : [];
  return { post, images, comments };
}

export function togglePostUpvote(database, postId, userId) {
  database.exec("BEGIN IMMEDIATE");
  try {
    const post = database.prepare(
      "SELECT review_status FROM posts WHERE id = ?",
    ).get(postId);
    if (!post || post.review_status !== "approved") {
      database.exec("ROLLBACK");
      return undefined;
    }

    const removed = database.prepare(
      "DELETE FROM post_upvotes WHERE post_id = ? AND user_id = ? RETURNING post_id",
    ).get(postId, userId);
    const upvoted = !removed;
    if (upvoted) {
      database.prepare(
        "INSERT INTO post_upvotes (post_id, user_id) VALUES (?, ?)",
      ).run(postId, userId);
    }
    const upvoteCount = database.prepare(
      "SELECT COUNT(*) AS count FROM post_upvotes WHERE post_id = ?",
    ).get(postId).count;
    database.exec("COMMIT");
    return { upvoted, upvote_count: upvoteCount };
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function addPostComment(database, postId, authorId, body) {
  const post = database.prepare(
    "SELECT review_status FROM posts WHERE id = ?",
  ).get(postId);
  if (!post || post.review_status !== "approved") return undefined;
  return database.prepare(`
    INSERT INTO post_comments (post_id, author_id, body)
    VALUES (?, ?, ?)
    RETURNING id, author_id, body, created_at
  `).get(postId, authorId, body);
}

export function updatePost(database, id, fields) {
  const images = fields.images ?? (fields.image ? [fields.image] : null);
  if (images !== null) normalizeImages(images);
  const imageClause = images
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
  if (images) values.push(images[0].mime, images[0].data);
  values.push(id);
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = database.prepare(`
      UPDATE posts
      SET type = ?, title = ?, location = ?, description = ?,
        review_status = ?, item_status = ?${imageClause}
      WHERE id = ?
      RETURNING id
    `).get(...values);
    if (result && images) saveAdditionalImages(database, id, images);
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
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
