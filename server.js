const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

const User = require('./models/User');
const Post = require('./models/Post');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'secret_key_123'; // In production, use .env

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Connect to MongoDB
mongoose.connect('mongodb://127.0.0.1:27017/minisocial')
  .then(() => console.log('MongoDB Connected'))
  .catch(err => console.log(err));

// Middleware to verify Token
const auth = (req, res, next) => {
  const token = req.header('x-auth-token');
  if (!token) return res.status(401).json({ msg: 'No token, authorization denied' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded.id;
    next();
  } catch (e) {
    res.status(400).json({ msg: 'Token is not valid' });
  }
};

// --- ROUTES ---

// 1. Register
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  try {
    let user = await User.findOne({ username });
    if (user) return res.status(400).json({ msg: 'User already exists' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    user = new User({ username, password: hashedPassword });
    await user.save();

    const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '1h' });
    res.json({ token, user: { id: user._id, username: user.username } });
  } catch (err) {
    res.status(500).send('Server Error');
  }
});

// 2. Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ msg: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ msg: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '1h' });
    res.json({ token, user: { id: user._id, username: user.username } });
  } catch (err) {
    res.status(500).send('Server Error');
  }
});

// 3. Get All Posts (Feed)
app.get('/api/posts', auth, async (req, res) => {
  try {
    // Populate user details for posts
    const posts = await Post.find()
      .sort({ createdAt: -1 })
      .populate('user', 'username')
      .populate('comments.user', 'username');
    res.json(posts);
  } catch (err) {
    res.status(500).send('Server Error');
  }
});

// 4. Create Post
app.post('/api/posts', auth, async (req, res) => {
  try {
    const newPost = new Post({
      content: req.body.content,
      user: req.user
    });
    const post = await newPost.save();
    await post.populate('user', 'username');
    res.json(post);
  } catch (err) {
    res.status(500).send('Server Error');
  }
});

// 5. Like Post
app.put('/api/posts/like/:id', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (post.likes.includes(req.user)) {
        // Unlike
        post.likes = post.likes.filter(id => id.toString() !== req.user);
    } else {
        // Like
        post.likes.push(req.user);
    }
    await post.save();
    res.json(post.likes);
  } catch (err) {
    res.status(500).send('Server Error');
  }
});

// 6. Comment on Post
app.post('/api/posts/comment/:id', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    const newComment = {
      user: req.user,
      text: req.body.text
    };
    post.comments.push(newComment);
    await post.save();
    res.json(post.comments);
  } catch (err) {
    res.status(500).send('Server Error');
  }
});

// 7. Get User Profile Data
app.get('/api/user/:id', auth, async (req, res) => {
    try {
        const user = await User.findById(req.params.id).select('-password');
        const posts = await Post.find({ user: req.params.id }).sort({ createdAt: -1 }).populate('user', 'username');
        res.json({ user, posts });
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

// 8. Follow User
app.put('/api/user/follow/:id', auth, async (req, res) => {
    try {
        const userToFollow = await User.findById(req.params.id);
        const currentUser = await User.findById(req.user);

        if (!userToFollow.followers.includes(req.user)) {
            await userToFollow.updateOne({ $push: { followers: req.user } });
            await currentUser.updateOne({ $push: { following: req.params.id } });
            res.json({ msg: 'Followed' });
        } else {
            await userToFollow.updateOne({ $pull: { followers: req.user } });
            await currentUser.updateOne({ $pull: { following: req.params.id } });
            res.json({ msg: 'Unfollowed' });
        }
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));