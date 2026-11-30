import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createPost,
  deletePost,
  addPostComment,
  getPostDetails,
  getPostImage,
  getProfilePhoto,
  listPosts,
  saveProfilePhoto,
  togglePostUpvote,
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

test("post galleries support up to five photos and replace them atomically", async (context) => {
  const database = openDatabase(":memory:");
  context.after(() => database.close());
  const admin = await registerUser(database, "admin@example.com", "Goodpass1!");
  promoteUser(database, admin.id);
  const images = Array.from({ length: 5 }, (_, index) => ({
    mime: "image/png",
    data: Buffer.from(`photo ${index + 1}`),
  }));
  const postId = createPost(database, admin.id, {
    type: "found",
    title: "Blue notebook",
    location: "Cafe",
    description: "On the table",
    images,
    isAdmin: true,
  });

  assert.equal(listPosts(database, { id: admin.id, role: "admin" })[0].image_count, 5);
  for (const [index, image] of images.entries()) {
    assert.equal(
      Buffer.from(getPostImage(database, postId, index).image_data).toString(),
      image.data.toString(),
    );
  }

  const replacementImages = images.slice(0, 2);
  updatePost(database, postId, {
    type: "found",
    title: "Blue notebook",
    location: "Cafe",
    description: "On the table",
    reviewStatus: "approved",
    itemStatus: "open",
    images: replacementImages,
  });
  assert.equal(listPosts(database, { id: admin.id, role: "admin" })[0].image_count, 2);
  assert.equal(getPostImage(database, postId, 3), undefined);
  assert.throws(() => createPost(database, admin.id, {
    type: "found",
    title: "Too many photos",
    location: "Cafe",
    description: "",
    images: [...images, images[0]],
    isAdmin: true,
  }), /between one and five/);

  deletePost(database, postId);
  assert.equal(getPostImage(database, postId), undefined);
});

test("published posts support one toggleable upvote per user and comments", async (context) => {
  const database = openDatabase(":memory:");
  context.after(() => database.close());
  const author = await registerUser(database, "author@example.com", "Goodpass1!");
  const voter = await registerUser(database, "voter@example.com", "Goodpass1!");
  const image = { mime: "image/png", data: Buffer.from("test image") };
  const postId = createPost(database, author.id, {
    type: "lost",
    title: "Green wallet",
    location: "Library",
    description: "Near the entrance",
    image,
    isAdmin: false,
  });

  assert.equal(togglePostUpvote(database, postId, voter.id), undefined);
  assert.equal(addPostComment(database, postId, voter.id, "I saw it nearby."), undefined);
  updatePost(database, postId, {
    type: "lost",
    title: "Green wallet",
    location: "Library",
    description: "Near the entrance",
    reviewStatus: "approved",
    itemStatus: "open",
  });

  assert.deepEqual(togglePostUpvote(database, postId, voter.id), {
    upvoted: true,
    upvote_count: 1,
  });
  assert.equal(
    listPosts(database, { id: voter.id, role: "user" }).find((post) => post.id === postId).viewer_upvoted,
    true,
  );
  assert.deepEqual(togglePostUpvote(database, postId, voter.id), {
    upvoted: false,
    upvote_count: 0,
  });
  assert.equal(addPostComment(database, postId, voter.id, "I saw it nearby.").body, "I saw it nearby.");
  const details = getPostDetails(database, postId, { id: author.id, role: "user" });
  assert.equal(details.comments.length, 1);
  assert.equal(details.comments[0].author_id, voter.id);
  assert.equal(details.comments[0].author_label, "Community member");
  assert.equal(details.comments[0].body, "I saw it nearby.");

  togglePostUpvote(database, postId, voter.id);
  deletePost(database, postId);
  assert.equal(getPostDetails(database, postId, { id: author.id, role: "user" }), undefined);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM post_upvotes WHERE post_id = ?").get(postId).count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM post_comments WHERE post_id = ?").get(postId).count, 0);
});
