const accountLabel = document.getElementById("account-label");
const accountAvatar = document.getElementById("account-avatar");
const roleBadge = document.getElementById("role-badge");
const logoutButton = document.getElementById("logout-button");
const profileDialog = document.getElementById("profile-dialog");
const postDialog = document.getElementById("post-dialog");
const postDetailDialog = document.getElementById("post-detail-dialog");
const postDetailMainImage = document.getElementById("post-detail-main-image");
const postDetailPhotoCount = document.getElementById("post-detail-photo-count");
const postDetailThumbnails = document.getElementById("post-detail-thumbnails");
const postDetailType = document.getElementById("post-detail-type");
const postDetailTitle = document.getElementById("post-detail-title");
const postDetailMeta = document.getElementById("post-detail-meta");
const postDetailDescription = document.getElementById("post-detail-description");
const postDetailUpvote = document.getElementById("post-detail-upvote");
const postCommentList = document.getElementById("post-comment-list");
const postCommentForm = document.getElementById("post-comment-form");
const postCommentInput = document.getElementById("post-comment-input");
const postCommentSubmit = document.getElementById("post-comment-submit");
const postCommentMessage = document.getElementById("post-comment-message");
const postDetailNotice = document.getElementById("post-detail-notice");
const profileToggle = document.getElementById("edit-profile");
const openPostButton = document.getElementById("open-post");
const sidebarPostButton = document.getElementById("sidebar-new-post");
const myPostsToggle = document.getElementById("my-posts-toggle");
const reviewToggle = document.getElementById("review-toggle");
const membersToggle = document.getElementById("members-toggle");
const activityList = document.getElementById("activity-list");
const filterButtons = document.querySelectorAll(".filter-chip");
const searchInput = document.getElementById("report-search");
const reportGrid = document.getElementById("report-grid");
const reviewGrid = document.getElementById("review-grid");
const myPostsGrid = document.getElementById("my-posts-grid");
const resultsCount = document.getElementById("results-count");
const emptyState = document.getElementById("empty-state");
const reviewEmpty = document.getElementById("review-empty");
const myPostsEmpty = document.getElementById("my-posts-empty");
const reviewCount = document.getElementById("review-count");
const reviewSection = document.getElementById("review-section");
const myPostsSection = document.getElementById("my-posts-section");
const membersSection = document.getElementById("members-section");
const adminTools = document.getElementById("admin-tools");
const userList = document.getElementById("user-list");
const homeDescription = document.getElementById("home-description");
const itemForm = document.getElementById("item-form");
const itemIdInput = document.getElementById("item-id");
const itemTitleInput = document.getElementById("item-title");
const itemTypeInput = document.getElementById("item-type");
const itemLocationInput = document.getElementById("item-location");
const itemDescriptionInput = document.getElementById("item-description");
const itemImageInput = document.getElementById("item-image");
const reviewStatusInput = document.getElementById("review-status");
const itemStatusInput = document.getElementById("item-status");
const adminPostSettings = document.getElementById("admin-post-settings");
const postFormTitle = document.getElementById("post-form-title");
const itemSubmit = document.getElementById("item-submit");
const itemCancel = document.getElementById("item-cancel");
const itemFormMessage = document.getElementById("item-form-message");
const profileForm = document.getElementById("profile-form");
const profileImageInput = document.getElementById("profile-image");
const profileMessage = document.getElementById("profile-message");
const boardMessage = document.getElementById("board-message");
let currentUser;
let isAdmin = false;
let posts = [];
let currentFilter = "all";
let currentDetailPostId = null;

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(new Error("Could not read the selected image.")));
    reader.readAsDataURL(file);
  });
}

async function selectedImage(input, required) {
  const file = input.files[0];
  if (!file) {
    if (required) throw new Error("Attach an image of the item.");
    return null;
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Choose a PNG, JPEG, or WebP image.");
  }
  if (file.size > 3 * 1024 * 1024) {
    throw new Error("Images must be smaller than 3 MB.");
  }
  return fileAsDataUrl(file);
}

async function selectedImages(input, required) {
  const files = Array.from(input.files);
  if (files.length === 0) {
    if (required) throw new Error("Attach at least one photo.");
    return null;
  }
  if (files.length > 5) throw new Error("A post can have up to five photos.");
  for (const file of files) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      throw new Error("Choose PNG, JPEG, or WebP photos.");
    }
    if (file.size > 3 * 1024 * 1024) {
      throw new Error("Each photo must be smaller than 3 MB.");
    }
  }
  return Promise.all(files.map(fileAsDataUrl));
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`The server returned an invalid response (${response.status}).`);
  }
  if (!response.ok) {
    const error = new Error(result.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return result;
}

function renderPostDetails(details) {
  const { post, images, comments } = details;
  currentDetailPostId = post.id;
  postDetailTitle.textContent = post.title;
  postDetailType.textContent = `${post.type} item`;
  const reviewLabel = post.review_status === "approved"
    ? "Published"
    : post.review_status === "hidden"
      ? "Hidden"
      : "Pending review";
  postDetailMeta.textContent = `${reviewLabel} · ${post.location} · ${formatDate(post.created_at)} · ${post.item_status}`;
  postDetailDescription.textContent = post.description;
  postDetailMainImage.src = images[0];
  postDetailMainImage.alt = `Photo 1 of ${post.title}`;
  postDetailPhotoCount.textContent = `Photo 1 of ${images.length}`;
  postDetailThumbnails.replaceChildren(...images.map((imageUrl, index) => {
    const thumbnail = document.createElement("button");
    thumbnail.type = "button";
    thumbnail.className = "post-detail-thumbnail";
    thumbnail.setAttribute("aria-label", `View photo ${index + 1} of ${post.title}`);
    const image = document.createElement("img");
    image.src = imageUrl;
    image.alt = "";
    image.loading = "lazy";
    thumbnail.append(image);
    thumbnail.addEventListener("click", () => {
      postDetailMainImage.src = imageUrl;
      postDetailMainImage.alt = `Photo ${index + 1} of ${post.title}`;
      postDetailPhotoCount.textContent = `Photo ${index + 1} of ${images.length}`;
      for (const button of postDetailThumbnails.children) {
        button.classList.toggle("active", button === thumbnail);
      }
    });
    if (index === 0) thumbnail.classList.add("active");
    return thumbnail;
  }));
  const canInteract = post.review_status === "approved";
  postDetailUpvote.disabled = !canInteract;
  postDetailUpvote.setAttribute("aria-pressed", String(post.viewer_upvoted));
  postDetailUpvote.textContent = `${post.viewer_upvoted ? "Upvoted" : "Upvote"} · ${post.upvote_count}`;
  postCommentForm.hidden = !canInteract;
  postDetailNotice.hidden = canInteract;
  postCommentMessage.textContent = "";
  postCommentList.replaceChildren();
  if (comments.length === 0) {
    postCommentList.append(makeElement("p", "post-comment-empty", "No comments yet."));
  } else {
    for (const comment of comments) {
      const entry = makeElement("article", "post-comment");
      const header = makeElement("div", "post-comment-header");
      header.append(
        makeElement("strong", "", comment.author_label),
        makeElement("time", "", formatDate(comment.created_at)),
      );
      entry.append(header, makeElement("p", "", comment.body));
      postCommentList.append(entry);
    }
  }
}

async function openPostDetails(postId) {
  const details = await apiRequest(`/api/posts/${postId}`);
  if (
    !details.post ||
    !Array.isArray(details.images) ||
    details.images.length < 1 ||
    details.images.length > 5 ||
    !Array.isArray(details.comments)
  ) {
    throw new Error("The server returned invalid post details.");
  }
  renderPostDetails(details);
  if (!postDetailDialog.open) postDetailDialog.showModal();
}

function createPostCard(post, controls = false) {
  const card = makeElement("article", "report-card");
  const openButton = makeElement("button", "post-card-open");
  openButton.type = "button";
  openButton.setAttribute("aria-label", `Open ${post.title} post details`);
  const image = makeElement("img", "post-thumbnail");
  image.src = post.image_url;
  image.alt = `Photo of ${post.title}`;
  image.loading = "lazy";
  openButton.append(image);

  const top = makeElement("div", "report-card-top");
  top.append(
    makeElement("span", `report-tag ${post.type}`, `${post.type} ITEM`),
    makeElement("time", "report-date", formatDate(post.created_at)),
  );
  const title = makeElement("h3", "", post.title);
  const location = makeElement("p", "report-location", post.location);
  const description = makeElement("p", "post-description", post.description);
  const state = makeElement(
    "span",
    `post-state ${post.review_status}`,
    `${post.review_status === "approved" ? "Published" : post.review_status === "hidden" ? "Hidden" : "Pending review"} · ${post.item_status}`,
  );
  openButton.append(top, title, location, description);
  if (controls && isAdmin && post.author_email) {
    openButton.append(makeElement("p", "post-author", `Posted by ${post.author_email}`));
  }
  openButton.append(state);
  const upvoteLabel = `${post.upvote_count} upvote${post.upvote_count === 1 ? "" : "s"}`;
  const commentLabel = `${post.comment_count} comment${post.comment_count === 1 ? "" : "s"}`;
  openButton.append(makeElement(
    "p",
    "post-card-engagement",
    `${post.image_count} ${post.image_count === 1 ? "photo" : "photos"} · ${upvoteLabel} · ${commentLabel}`,
  ));
  card.append(openButton);

  if (controls && isAdmin) {
    const settings = makeElement("div", "post-card-settings");
    const review = document.createElement("select");
    review.setAttribute("aria-label", `Review status for ${post.title}`);
    for (const [value, label] of [["pending", "Pending review"], ["approved", "Published"], ["hidden", "Hidden"]]) {
      const option = makeElement("option", "", label);
      option.value = value;
      option.selected = post.review_status === value;
      review.append(option);
    }
    const itemStatus = document.createElement("select");
    itemStatus.setAttribute("aria-label", `Item status for ${post.title}`);
    for (const [value, label] of [["open", "Open"], ["resolved", "Resolved"]]) {
      const option = makeElement("option", "", label);
      option.value = value;
      option.selected = post.item_status === value;
      itemStatus.append(option);
    }
    const save = makeElement(
      "button",
      "edit-button",
      post.review_status === "pending" && review.value !== "hidden" ? "Accept Post" : "Save status",
    );
    save.type = "button";
    review.addEventListener("change", () => {
      save.textContent = post.review_status === "pending" && review.value !== "hidden"
        ? "Accept Post"
        : "Save status";
    });
    save.addEventListener("click", async () => {
      save.disabled = true;
      const acceptingPost = post.review_status === "pending" && review.value !== "hidden";
      try {
        await apiRequest(`/api/posts/${post.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            type: post.type,
            title: post.title,
            location: post.location,
            description: post.description,
            reviewStatus: acceptingPost ? "approved" : review.value,
            itemStatus: itemStatus.value,
          }),
        });
        await loadPosts();
        boardMessage.textContent = acceptingPost ? "Post accepted and published." : "Post status updated.";
      } catch (error) {
        boardMessage.textContent = error.message;
      } finally {
        save.disabled = false;
      }
    });
    const edit = makeElement("button", "edit-button", "Edit post");
    edit.type = "button";
    edit.addEventListener("click", () => beginEdit(post));
    const remove = makeElement("button", "delete-button", "Delete");
    remove.type = "button";
    remove.addEventListener("click", async () => {
      if (!window.confirm(`Delete "${post.title}" permanently?`)) return;
      try {
        await apiRequest(`/api/posts/${post.id}`, { method: "DELETE" });
        await loadPosts();
        boardMessage.textContent = "Post deleted.";
      } catch (error) {
        boardMessage.textContent = error.message;
      }
    });
    settings.append(review, itemStatus, save, edit, remove);
    card.append(settings);
  }
  openButton.addEventListener("click", () => {
    openPostDetails(post.id).catch((error) => {
      boardMessage.textContent = `Could not open post: ${error.message}`;
    });
  });
  return card;
}

function renderPosts() {
  const query = searchInput.value.trim().toLowerCase();
  const publicPosts = posts.filter((post) =>
    post.review_status === "approved" &&
    (currentFilter === "all" || post.type === currentFilter) &&
    `${post.type} ${post.title} ${post.location} ${post.description}`.toLowerCase().includes(query),
  );
  reportGrid.replaceChildren(...publicPosts.map((post) => createPostCard(post)));
  resultsCount.textContent = `${publicPosts.length} ${publicPosts.length === 1 ? "post" : "posts"}`;
  emptyState.hidden = publicPosts.length !== 0;

  const reviewPosts = posts;
  if (isAdmin) {
    reviewGrid.replaceChildren(...reviewPosts.map((post) => createPostCard(post, true)));
    reviewCount.textContent = `${posts.filter((post) => post.review_status === "pending").length} pending`;
    reviewEmpty.hidden = reviewPosts.length !== 0;
  }
  const ownPosts = posts.filter((post) => post.author_id === currentUser.id);
  myPostsGrid.replaceChildren(...ownPosts.map((post) => createPostCard(post)));
  myPostsEmpty.hidden = ownPosts.length !== 0;

  const activityPosts = posts
    .filter((post) => post.review_status === "approved")
    .slice(0, 6);
  activityList.replaceChildren();
  if (activityPosts.length === 0) {
    activityList.append(makeElement("p", "sidebar-empty", "New community posts will show up here."));
  } else {
    for (const post of activityPosts) {
      const activity = makeElement("button", "activity-item");
      activity.type = "button";
      const dot = makeElement("span", `activity-dot ${post.type}`);
      const copy = makeElement("span", "activity-copy");
      copy.append(
        makeElement("strong", "", post.title),
        makeElement("small", "", `${post.type === "lost" ? "Lost" : "Found"} · ${post.location}`),
      );
      activity.append(dot, copy);
      activity.addEventListener("click", () => {
        searchInput.value = post.title;
        switchView("browse");
        renderPosts();
        document.getElementById("browse").scrollIntoView({ behavior: "smooth" });
      });
      activityList.append(activity);
    }
  }
}

function beginEdit(post) {
  itemIdInput.value = String(post.id);
  itemTitleInput.value = post.title;
  itemTypeInput.value = post.type;
  itemLocationInput.value = post.location;
  itemDescriptionInput.value = post.description;
  reviewStatusInput.value = post.review_status;
  itemStatusInput.value = post.item_status;
  itemImageInput.required = false;
  itemSubmit.textContent = "Save changes";
  itemCancel.hidden = false;
  postFormTitle.textContent = "Edit post";
  itemFormMessage.textContent = `Editing: ${post.title}. Leave photos empty to keep the current gallery.`;
  postDialog.showModal();
  itemTitleInput.focus();
}

function clearPostForm() {
  itemForm.reset();
  itemIdInput.value = "";
  reviewStatusInput.value = isAdmin ? "approved" : "pending";
  itemStatusInput.value = "open";
  itemImageInput.required = true;
  itemSubmit.textContent = "Publish post";
  itemCancel.hidden = true;
  postFormTitle.textContent = "Create a post";
  itemFormMessage.textContent = "";
}

function switchView(view) {
  const browsePanel = document.getElementById("browse-panel");
  browsePanel.hidden = view !== "browse";
  myPostsSection.hidden = view !== "mine";
  reviewSection.hidden = view !== "review";
  membersSection.hidden = view !== "members";
  document.querySelectorAll(".dashboard-nav-link").forEach((link) => {
    link.classList.toggle(
      "active",
      (view === "browse" && link.getAttribute("href") === "#browse") ||
      (view === "mine" && link === myPostsToggle) ||
      (view === "review" && link === reviewToggle) ||
      (view === "members" && link === membersToggle),
    );
  });
}

async function loadPosts() {
  const result = await apiRequest("/api/posts");
  if (!Array.isArray(result.posts)) throw new Error("The server returned invalid posts.");
  posts = result.posts;
  renderPosts();
}

async function loadUsers() {
  if (!isAdmin) return;
  const result = await apiRequest("/api/admin/users");
  userList.replaceChildren();
  for (const user of result.users) {
    const row = makeElement("div", "user-row");
    const identity = makeElement("span", "", user.email);
    const role = makeElement("span", "user-role", user.role === "admin" ? "Admin" : "User");
    row.append(identity, role);
    if (user.role === "user") {
      const promote = makeElement("button", "edit-button", "Promote to admin");
      promote.type = "button";
      promote.addEventListener("click", async () => {
        promote.disabled = true;
        try {
          await apiRequest(`/api/admin/users/${user.id}/promote`, { method: "POST" });
          await loadUsers();
          boardMessage.textContent = `${user.email} is now an admin.`;
        } catch (error) {
          boardMessage.textContent = error.message;
        }
      });
      row.append(promote);
    }
    userList.append(row);
  }
}

logoutButton.addEventListener("click", async () => {
  try {
    await apiRequest("/api/logout", { method: "POST" });
    window.location.href = "index.html";
  } catch (error) {
    console.error("Could not sign out.", error);
    boardMessage.textContent = error.message;
  }
});

searchInput.addEventListener("input", renderPosts);
itemCancel.addEventListener("click", clearPostForm);
openPostButton.addEventListener("click", () => {
  clearPostForm();
  postDialog.showModal();
});
sidebarPostButton.addEventListener("click", () => {
  clearPostForm();
  postDialog.showModal();
});
profileToggle.addEventListener("click", () => profileDialog.showModal());
myPostsToggle.addEventListener("click", () => switchView("mine"));
reviewToggle.addEventListener("click", () => switchView("review"));
membersToggle.addEventListener("click", () => switchView("members"));
document.querySelector('.dashboard-nav-link[href="#browse"]').addEventListener("click", () => {
  searchInput.value = "";
  switchView("browse");
});

for (const button of filterButtons) {
  button.addEventListener("click", () => {
    currentFilter = button.dataset.filter;
    for (const filterButton of filterButtons) {
      filterButton.classList.toggle("active", filterButton === button);
    }
    switchView("browse");
    renderPosts();
  });
}

itemForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!itemForm.reportValidity()) return;
  const isEditing = Boolean(itemIdInput.value);
  itemSubmit.disabled = true;
  try {
    const images = await selectedImages(itemImageInput, !isEditing);
    const payload = {
      type: itemTypeInput.value,
      title: itemTitleInput.value.trim(),
      location: itemLocationInput.value.trim(),
      description: itemDescriptionInput.value.trim(),
      ...(images ? { images } : {}),
      ...(!isEditing && isAdmin
        ? { reviewStatus: reviewStatusInput.value, itemStatus: itemStatusInput.value }
        : {}),
    };
    if (isEditing) {
      await apiRequest(`/api/posts/${itemIdInput.value}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...payload,
          reviewStatus: reviewStatusInput.value,
          itemStatus: itemStatusInput.value,
        }),
      });
    } else {
      await apiRequest("/api/posts", { method: "POST", body: JSON.stringify(payload) });
    }
    clearPostForm();
    postDialog.close();
    await loadPosts();
    boardMessage.textContent = isEditing
      ? "Post updated."
      : isAdmin
        ? payload.reviewStatus === "pending"
          ? "Post submitted for review."
          : payload.reviewStatus === "hidden"
            ? "Post created as hidden."
            : "Post published."
        : "Post submitted for admin review.";
  } catch (error) {
    itemFormMessage.textContent = error.message;
  } finally {
    itemSubmit.disabled = false;
  }
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  profileMessage.textContent = "";
  try {
    const image = await selectedImage(profileImageInput, true);
    const result = await apiRequest("/api/profile/photo", {
      method: "PUT",
      body: JSON.stringify({ image }),
    });
    accountAvatar.src = `${result.avatar_url}?updated=${Date.now()}`;
    accountAvatar.hidden = false;
    profileForm.reset();
    profileMessage.textContent = "Profile picture updated.";
    profileDialog.close();
  } catch (error) {
    profileMessage.textContent = error.message;
  }
});

postDetailUpvote.addEventListener("click", async () => {
  if (currentDetailPostId === null) return;
  postDetailUpvote.disabled = true;
  postCommentMessage.textContent = "";
  try {
    await apiRequest(`/api/posts/${currentDetailPostId}/upvote`, { method: "POST" });
    await loadPosts();
    await openPostDetails(currentDetailPostId);
  } catch (error) {
    postCommentMessage.textContent = error.message;
  } finally {
    postDetailUpvote.disabled = false;
  }
});

postCommentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (currentDetailPostId === null || !postCommentForm.reportValidity()) return;
  postCommentSubmit.disabled = true;
  postCommentMessage.textContent = "";
  try {
    await apiRequest(`/api/posts/${currentDetailPostId}/comments`, {
      method: "POST",
      body: JSON.stringify({ text: postCommentInput.value }),
    });
    postCommentForm.reset();
    await loadPosts();
    await openPostDetails(currentDetailPostId);
  } catch (error) {
    postCommentMessage.textContent = error.message;
  } finally {
    postCommentSubmit.disabled = false;
  }
});

async function initializeHome() {
  try {
    const result = await apiRequest("/api/session");
    if (
      !result.user ||
      typeof result.user.email !== "string" ||
      !["admin", "user"].includes(result.user.role)
    ) {
      throw new Error("The server returned invalid account details.");
    }
    currentUser = result.user;
    isAdmin = currentUser.role === "admin";
    accountLabel.textContent = currentUser.email;
    roleBadge.textContent = isAdmin ? "Admin" : "User";
    roleBadge.classList.toggle("admin", isAdmin);
    adminTools.hidden = !isAdmin;
    reviewToggle.hidden = !isAdmin;
    membersToggle.hidden = !isAdmin;
    adminPostSettings.hidden = !isAdmin;
    itemImageInput.required = true;
    if (currentUser.avatar_url) {
      accountAvatar.src = currentUser.avatar_url;
      accountAvatar.hidden = false;
    }
    homeDescription.textContent = isAdmin
      ? "Browse posts, review submissions, and help your community reconnect with lost items."
      : "Browse recent lost-and-found posts from your community.";
    switchView("browse");
  } catch (error) {
    if (error.status === 401) {
      window.location.replace("index.html");
      return;
    }
    console.error("Could not verify the account.", error);
    boardMessage.textContent = error.message;
    return;
  }

  try {
    await Promise.all([loadPosts(), loadUsers()]);
  } catch (error) {
    console.error("Could not load community data.", error);
    boardMessage.textContent = `Could not load the community board: ${error.message}`;
  }
}

initializeHome();
