const API_URL = 'http://localhost:3000/api';

// --- Auth Helpers ---
function getToken() { return localStorage.getItem('token'); }
function getCurrentUser() { const u = localStorage.getItem('user'); return u ? JSON.parse(u) : null; }

async function authRequest(endpoint, method, body) {
    const token = getToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['x-auth-token'] = token;
    
    const res = await fetch(`${API_URL}${endpoint}`, { 
        method, 
        headers, 
        body: body ? JSON.stringify(body) : null 
    });
    return res.json();
}

// --- Auth Functions ---
async function register() {
    const username = document.getElementById('reg-username').value;
    const password = document.getElementById('reg-password').value;
    if(!username || !password) return alert("Please fill all fields");
    
    const data = await authRequest('/register', 'POST', { username, password });
    handleAuth(data);
}

async function login() {
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    if(!username || !password) return alert("Please fill all fields");

    const data = await authRequest('/login', 'POST', { username, password });
    handleAuth(data);
}

function handleAuth(data) {
    if (data.token) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        window.location.reload();
    } else {
        alert(data.msg || "Error logging in");
    }
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.reload();
}

// --- UI Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    const token = getToken();
    const user = getCurrentUser();
    
    if (token && user) {
        document.getElementById('auth-section').style.display = 'none';
        document.getElementById('feed-section').style.display = 'block';
        document.getElementById('nav-user-area').style.display = 'flex';
        
        document.getElementById('nav-username').innerText = user.username;
        document.getElementById('user-avatar').innerText = user.username.charAt(0).toUpperCase();
        
        // Set My Profile Link with User ID
        document.getElementById('my-profile-link').href = `profile.html?id=${user.id}`;
        
        loadPosts();
    }
});

// --- Post Functions ---
async function loadPosts() {
    const posts = await authRequest('/posts', 'GET');
    const container = document.getElementById('posts-container');
    const currentUser = getCurrentUser();
    container.innerHTML = '';

    if(posts.length === 0) {
        container.innerHTML = '<div class="text-center text-muted py-5">No posts yet. Be the first to post!</div>';
        return;
    }

    posts.forEach(post => {
        const isLiked = post.likes.includes(currentUser.id);
        const likeClass = isLiked ? 'liked' : '';
        
        // Generate Comments
        let commentsHtml = '';
        post.comments.slice(0, 2).forEach(c => {
            commentsHtml += `<div class="comment"><strong>${c.user ? c.user.username : 'U'}</strong> ${c.text}</div>`;
        });
        
        const html = `
            <div class="post-card">
                <div class="post-header">
                    <div class="avatar-circle" style="width:48px; height:48px; font-size:18px;">
                        ${post.user.username.charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <a href="profile.html?id=${post.user._id}" class="post-author">${post.user.username}</a>
                        <div class="post-time">${timeAgo(post.createdAt)}</div>
                    </div>
                </div>
                <div class="post-content">${escapeHtml(post.content)}</div>
                
                <div class="interaction-bar">
                    <button class="interaction-btn ${likeClass}" onclick="likePost('${post._id}')">
                        <i class="${isLiked ? 'fa-solid' : 'fa-regular'} fa-heart"></i> 
                        <span>${post.likes.length}</span>
                    </button>
                    <button class="interaction-btn" onclick="toggleComments('${post._id}')">
                        <i class="fa-regular fa-comment"></i> 
                        <span>${post.comments.length}</span>
                    </button>
                </div>

                <div id="comments-${post._id}" class="comments-section" style="display:none;">
                    <div class="mb-2">${commentsHtml}</div>
                    <div class="d-flex gap-2">
                        <input type="text" id="comment-input-${post._id}" class="form-control form-control-sm" placeholder="Add a comment...">
                        <button class="btn btn-primary btn-sm" onclick="commentPost('${post._id}')">Post</button>
                    </div>
                </div>
            </div>
        `;
        container.innerHTML += html;
    });
}

async function createPost() {
    const content = document.getElementById('post-content').value;
    if (!content.trim()) return alert('Post cannot be empty');

    await authRequest('/posts', 'POST', { content });
    document.getElementById('post-content').value = '';
    loadPosts();
}

async function likePost(postId) {
    await authRequest(`/posts/like/${postId}`, 'PUT');
    loadPosts();
}

function toggleComments(postId) {
    const el = document.getElementById(`comments-${postId}`);
    el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

async function commentPost(postId) {
    const text = document.getElementById(`comment-input-${postId}`).value;
    if (!text.trim()) return;

    await authRequest(`/posts/comment/${postId}`, 'POST', { text });
    loadPosts();
}

// --- Profile Functions ---
async function loadProfile(userId) {
    const currentUser = getCurrentUser();
    
    if (!userId) {
        // If no userId in URL, redirect to login or show error
        alert("User not found");
        window.location.href = 'index.html';
        return;
    }

    const data = await authRequest(`/user/${userId}`, 'GET');
    
    if (!data.user) {
        alert("User not found");
        return;
    }
    
    document.getElementById('profile-username').innerText = data.user.username;
    document.getElementById('profile-avatar').innerText = data.user.username.charAt(0).toUpperCase();
    document.getElementById('posts-count').innerText = data.posts.length;
    document.getElementById('followers-count').innerText = data.user.followers.length;
    document.getElementById('following-count').innerText = data.user.following.length;

    // Follow Button Logic
    const btn = document.getElementById('follow-btn');
    if (userId === currentUser.id) {
        btn.style.display = 'none'; // Hide follow button on own profile
    } else {
        btn.style.display = 'inline-block';
        const isFollowing = data.user.followers.includes(currentUser.id);
        btn.innerText = isFollowing ? 'Unfollow' : 'Follow';
        btn.className = isFollowing ? 'btn btn-outline-primary px-5' : 'btn btn-primary px-5';
    }

    // Render Posts
    const postsContainer = document.getElementById('user-posts');
    if(data.posts.length === 0) {
        postsContainer.innerHTML = '<p class="text-center text-muted py-4">No posts yet.</p>';
    } else {
        data.posts.forEach(post => {
            postsContainer.innerHTML += `
                <div class="post-card">
                    <div class="post-content">${escapeHtml(post.content)}</div>
                    <div class="interaction-bar" style="border:none; padding-top:5px;">
                        <small class="text-muted">${timeAgo(post.createdAt)}</small>
                        <small class="text-muted"><i class="fa-regular fa-heart"></i> ${post.likes.length}</small>
                        <small class="text-muted"><i class="fa-regular fa-comment"></i> ${post.comments.length}</small>
                    </div>
                </div>
            `;
        });
    }
}

async function toggleFollow() {
    const urlParams = new URLSearchParams(window.location.search);
    const profileId = urlParams.get('id');
    if (!profileId) return;
    await authRequest(`/user/follow/${profileId}`, 'PUT');
    loadProfile(profileId);
}

// --- Utilities ---
function timeAgo(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);
    
    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + "y ago";
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + "m ago";
    interval = seconds / 86400;
    if (interval > 1) return Math.floor(interval) + "d ago";
    interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + "h ago";
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + "m ago";
    return "Just now";
}

function escapeHtml(text) {
    if (!text) return '';
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return text.replace(/[&<>"']/g, m => map[m]);
}