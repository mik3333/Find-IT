import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createPost,
  deletePost,
  getPostImage,
  getProfilePhoto,
  listPosts,
  saveProfilePhoto,
  updatePost,
} from "../src/community.js";
import { findUserById, openDatabase, promoteUser } from "../src/database.js";
import { registerUser } from "../src/auth.js";

test("community posts persist review state, item status, and images", async (context) => {
  const database = openDatabase(":memory:");
  context.after(() => database.close());
  const author = await registerUser(database, "author@example.com", "Goodpass1!");
  const otherUser = await registerUser(database, "other@example.com", "Goodpass1!");
  const admin = await registerUser(database, "admin@example.com", "Goodpass1!");
  promoteUser(database, admin.id);
  assert.equal(findUserById(database, admin.id).role, "admin");
  const image = { mime: "image/png", data: Buffer.from("test image") };

  const postId = createPost(database, author.id, {
    type: "lost",
    title: "Green wallet",
    location: "Library",
    description: "Near the entrance",
    image,
    isAdmin: false,
  });
  const adminPostId = createPost(database, admin.id, {
    type: "found",
    title: "Blue notebook",
    location: "Cafe",
    description: "On the table",
    image,
    isAdmin: true,
  });

  const authorPosts = listPosts(database, { id: author.id, role: "user" });
  assert.deepEqual(authorPosts.map((post) => post.id), [adminPostId, postId]);
  assert.equal(authorPosts[0].review_status, "approved");
  assert.equal(authorPosts[1].review_status, "pending");
  assert.equal(Buffer.from(getPostImage(database, postId).image_data).toString(), image.data.toString());
  assert.deepEqual(
    listPosts(database, { id: otherUser.id, role: "user" }).map((post) => post.id),
    [adminPostId],
  );

  updatePost(database, postId, {
    type: "lost",
    title: "Green wallet by east entrance",
    location: "East entrance",
    description: "Near the library entrance",
    reviewStatus: "approved",
    itemStatus: "resolved",
    image: null,
  });
  const visiblePosts = listPosts(database, { id: admin.id, role: "admin" });
  assert.deepEqual(visiblePosts.map((post) => post.id), [adminPostId, postId]);
  assert.equal(visiblePosts[1].author_email, "author@example.com");
  assert.equal(visiblePosts[1].title, "Green wallet by east entrance");
  assert.equal(visiblePosts[1].location, "East entrance");
  assert.equal(visiblePosts[1].item_status, "resolved");
  assert.equal(getPostImage(database, postId).review_status, "approved");
  assert.deepEqual(
    listPosts(database, { id: otherUser.id, role: "user" }).map((post) => post.id),
    [adminPostId, postId],
  );

  saveProfilePhoto(database, author.id, image);
  assert.equal(getProfilePhoto(database, author.id).avatar_mime, "image/png");
  assert.equal(Buffer.from(getProfilePhoto(database, author.id).avatar_data).toString(), image.data.toString());
  assert.equal(deletePost(database, postId).id, postId);
  assert.equal(getPostImage(database, postId), undefined);
});

test("admin post creation honors selected review and item statuses", async (context) => {
  const database = openDatabase(":memory:");
  context.after(() => database.close());
  const admin = await registerUser(database, "admin@example.com", "Goodpass1!");
  promoteUser(database, admin.id);
  const image = { mime: "image/png", data: Buffer.from("test image") };

  const postId = createPost(database, admin.id, {
    type: "found",
    title: "Blue notebook",
    location: "Cafe",
    description: "On the table",
    image,
    isAdmin: true,
    reviewStatus: "hidden",
    itemStatus: "resolved",
  });

  const [post] = listPosts(database, { id: admin.id, role: "admin" });
  assert.equal(post.id, postId);
  assert.equal(post.review_status, "hidden");
  assert.equal(post.item_status, "resolved");
});
