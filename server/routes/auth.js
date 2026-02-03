import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDB } from '../../db/config.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Register
router.post('/register', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Password length validation
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    // All new registrations default to 'registered' role
    // Admin and Editor roles must be assigned by an admin
    const userRole = 'registered';

    // Check JWT_SECRET is set
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'your_jwt_secret_key_change_in_production') {
      console.warn('Warning: Using default JWT_SECRET. Change this in production!');
    }

    const db = await getDB();

    // Normalize email
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user exists (using normalized email)
    const existingUser = await db.collection('users').findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const result = await db.collection('users').insertOne({
      email: normalizedEmail,
      passwordHash,
      role: userRole,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    const user = {
      id: result.insertedId.toString(),
      email: normalizedEmail,
      role: userRole
    };

    // Generate JWT
    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      user,
      token
    });
  } catch (error) {
    console.error('Registration error:', {
      message: error.message,
      name: error.name,
      code: error.code,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });

    // Handle MongoDB duplicate key error (email unique constraint)
    if (error.code === 11000 || error.code === 11001) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }
    // Handle other MongoDB errors
    if (error.name === 'MongoError' || error.name === 'MongoServerError' || error.name === 'MongoNetworkError') {
      return res.status(500).json({ 
        error: 'Database connection error. Please try again later.',
        ...(process.env.NODE_ENV === 'development' && { details: error.message })
      });
    }
    // Handle JWT errors
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenError') {
      return res.status(500).json({ error: 'Token generation failed' });
    }
    next(error);
  }
});

// Login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const db = await getDB();

    // Normalize email for lookup
    const normalizedEmail = email.toLowerCase().trim();

    // Find user
    const user = await db.collection('users').findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.passwordHash);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate JWT
    const token = jwt.sign(
      { userId: user._id.toString(), email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      user: { id: user._id.toString(), email: user.email, role: user.role },
      token
    });
  } catch (error) {
    next(error);
  }
});

// Get current user
router.get('/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

export default router;
