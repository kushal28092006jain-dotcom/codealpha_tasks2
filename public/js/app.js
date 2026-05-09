const API_URL = '/api';

const app = {
    user: JSON.parse(localStorage.getItem('user')) || null,
    token: localStorage.getItem('token') || null,
    currentView: 'feed',
    activePostId: null,

    init() {
        this.cacheDOM();
        this.bindEvents();
        this.updateView();
        if (this.token) this.loadFeed();
    },

    cacheDOM() {
        this.authView = document.getElementById('auth-view');
        this.mainView = document.getElementById('main-view');
        this.authForm = document.getElementById('auth-form');
        this.loginTab = document.getElementById('login-tab');
        this.registerTab = document.getElementById('register-tab');
        this.authBtn = document.getElementById('auth-btn');
        this.authError = document.getElementById('auth-error');
        this.usernameInput = document.getElementById('username');
        this.passwordInput = document.getElementById('password');
        
        this.navUsername = document.getElementById('nav-username');
        this.logoutBtn = document.getElementById('logout-btn');
        this.profileBtn = document.getElementById('profile-btn');
        
        this.feedSection = document.getElementById('feed-section');
        this.profileSection = document.getElementById('profile-section');
        this.postsContainer = document.getElementById('posts-container');
        this.postContent = document.getElementById('post-content');
        this.submitPost = document.getElementById('submit-post');
        
        this.profileUsername = document.getElementById('profile-username');
        this.profileBio = document.getElementById('profile-bio');
        this.followersCount = document.getElementById('followers-count');
        this.followingCount = document.getElementById('following-count');
        this.followBtn = document.getElementById('follow-btn');
        this.profilePosts = document.getElementById('profile-posts');
        
        this.commentsModal = document.getElementById('comments-modal');
        this.modalCommentsList = document.getElementById('modal-comments-list');
        this.commentInput = document.getElementById('comment-input');
        this.submitComment = document.getElementById('submit-comment');
        this.closeModal = document.querySelector('.close');
    },

    bindEvents() {
        this.loginTab.onclick = () => this.setAuthMode('login');
        this.registerTab.onclick = () => this.setAuthMode('register');
        this.authForm.onsubmit = (e) => this.handleAuth(e);
        this.logoutBtn.onclick = () => this.logout();
        this.submitPost.onclick = () => this.handleCreatePost();
        this.profileBtn.onclick = () => this.showProfile(this.user.id);
        this.closeModal.onclick = () => this.commentsModal.classList.add('hidden');
        this.submitComment.onclick = () => this.handleCreateComment();
        
        window.onclick = (e) => {
            if (e.target == this.commentsModal) this.commentsModal.classList.add('hidden');
        };
    },

    setAuthMode(mode) {
        this.authMode = mode;
        this.loginTab.classList.toggle('active', mode === 'login');
        this.registerTab.classList.toggle('active', mode === 'register');
        this.authBtn.innerText = mode === 'login' ? 'Login' : 'Register';
        this.authError.innerText = '';
    },

    updateView() {
        if (this.token) {
            this.authView.classList.add('hidden');
            this.mainView.classList.remove('hidden');
            this.navUsername.innerText = this.user.username;
        } else {
            this.authView.classList.remove('hidden');
            this.mainView.classList.add('hidden');
            this.setAuthMode('login');
        }
    },

    async handleAuth(e) {
        e.preventDefault();
        const username = this.usernameInput.value;
        const password = this.passwordInput.value;
        const endpoint = this.authMode === 'login' ? '/login' : '/register';

        try {
            const res = await fetch(`${API_URL}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const data = await res.json();

            if (res.ok) {
                if (this.authMode === 'login') {
                    this.token = data.token;
                    this.user = { id: data.id, username: data.username };
                    localStorage.setItem('token', this.token);
                    localStorage.setItem('user', JSON.stringify(this.user));
                    this.updateView();
                    this.loadFeed();
                } else {
                    alert('Registration successful! Please login.');
                    this.setAuthMode('login');
                }
            } else {
                this.authError.innerText = data.message || 'Auth failed';
            }
        } catch (err) {
            this.authError.innerText = 'Server error';
        }
    },

    logout() {
        this.token = null;
        this.user = null;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        this.updateView();
    },

    async loadFeed() {
        try {
            const res = await fetch(`${API_URL}/posts`);
            const posts = await res.json();
            this.renderPosts(posts, this.postsContainer);
        } catch (err) {
            console.error(err);
        }
    },

    renderPosts(posts, container) {
        container.innerHTML = posts.map(post => `
            <div class="post-card">
                <div class="post-header">
                    <span class="post-user" onclick="app.showProfile(${post.user_id})">@${post.username}</span>
                    <span class="post-date">${new Date(post.created_at).toLocaleDateString()}</span>
                </div>
                <div class="post-content">${post.content}</div>
                <div class="post-actions">
                    <button class="action-btn" onclick="app.handleLike(${post.id}, this)">
                        ❤️ <span>${post.likes_count}</span>
                    </button>
                    <button class="action-btn" onclick="app.showComments(${post.id})">
                        💬 <span>${post.comments_count}</span>
                    </button>
                </div>
            </div>
        `).join('');
    },

    async handleCreatePost() {
        const content = this.postContent.value;
        if (!content) return;

        try {
            const res = await fetch(`${API_URL}/posts`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({ content })
            });
            if (res.ok) {
                this.postContent.value = '';
                this.loadFeed();
            }
        } catch (err) {
            console.error(err);
        }
    },

    async handleLike(postId, btn) {
        if (!this.token) return alert('Please login to like');
        try {
            const res = await fetch(`${API_URL}/posts/${postId}/like`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await res.json();
            const countSpan = btn.querySelector('span');
            let count = parseInt(countSpan.innerText);
            countSpan.innerText = data.liked ? count + 1 : count - 1;
            btn.classList.toggle('liked', data.liked);
        } catch (err) {
            console.error(err);
        }
    },

    async showComments(postId) {
        this.activePostId = postId;
        this.commentsModal.classList.remove('hidden');
        this.modalCommentsList.innerHTML = 'Loading...';
        
        try {
            const res = await fetch(`${API_URL}/posts/${postId}/comments`);
            const comments = await res.json();
            this.modalCommentsList.innerHTML = comments.map(c => `
                <div class="comment-item">
                    <div class="comment-user">@${c.username}</div>
                    <div class="comment-content">${c.content}</div>
                </div>
            `).join('') || '<p>No comments yet.</p>';
        } catch (err) {
            console.error(err);
        }
    },

    async handleCreateComment() {
        const content = this.commentInput.value;
        if (!content || !this.activePostId) return;

        try {
            const res = await fetch(`${API_URL}/posts/${this.activePostId}/comments`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({ content })
            });
            if (res.ok) {
                this.commentInput.value = '';
                this.showComments(this.activePostId);
                this.loadFeed();
            }
        } catch (err) {
            console.error(err);
        }
    },

    async showProfile(userId) {
        this.feedSection.classList.add('hidden');
        this.profileSection.classList.remove('hidden');
        this.profilePosts.innerHTML = 'Loading...';

        try {
            const res = await fetch(`${API_URL}/users/${userId}`);
            const data = await res.json();

            this.profileUsername.innerText = `@${data.username}`;
            this.profileBio.innerText = data.bio || 'No bio yet.';
            this.followersCount.innerText = data.followers;
            this.followingCount.innerText = data.following;

            if (this.user && this.user.id !== userId) {
                this.followBtn.classList.remove('hidden');
                this.followBtn.onclick = () => this.handleFollow(userId);
            } else {
                this.followBtn.classList.add('hidden');
            }

            this.renderPosts(data.posts, this.profilePosts);
        } catch (err) {
            console.error(err);
        }
    },

    async handleFollow(userId) {
        if (!this.token) return alert('Please login to follow');
        try {
            const res = await fetch(`${API_URL}/users/${userId}/follow`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await res.json();
            this.followBtn.innerText = data.followed ? 'Unfollow' : 'Follow';
            this.showProfile(userId);
        } catch (err) {
            console.error(err);
        }
    },

    showFeed() {
        this.feedSection.classList.remove('hidden');
        this.profileSection.classList.add('hidden');
        this.loadFeed();
    }
};

document.addEventListener('DOMContentLoaded', () => app.init());
window.app = app; // Expose to global for onclick handlers
