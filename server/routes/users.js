import express from 'express';
import { getDB } from '../../db/config.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';

const router = express.Router();

// All routes require authentication and admin role
router.use(authenticateToken);
router.use(requireRole('admin'));

/**
 * GET /api/users
 * List all users (admin only)
 * Query params: search (email search), role (filter by role)
 */
router.get('/', async (req, res, next) => {
  try {
    const { search, role } = req.query;
    const db = await getDB();

    // Build query
    const query = {};
    if (search) {
      query.email = { $regex: search, $options: 'i' }; // Case-insensitive search
    }
    if (role) {
      query.role = role;
    }

    const users = await db.collection('users')
      .find(query, { projection: { passwordHash: 0 } }) // Exclude password hash
      .sort({ createdAt: -1 })
      .toArray();

    // Format user data
    const formattedUsers = users.map(user => ({
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    }));

    res.json({ users: formattedUsers });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/users
 * Create a new user (admin only)
 */
router.post('/', async (req, res, next) => {
  try {
    const { email, password, role = 'registered' } = req.body;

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

    // Validate role
    const validRoles = ['admin', 'editor', 'registered'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ 
        error: `Invalid role. Must be one of: ${validRoles.join(', ')}` 
      });
    }

    const db = await getDB();
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const existingUser = await db.collection('users').findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const result = await db.collection('users').insertOne({
      email: normalizedEmail,
      passwordHash,
      role,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    const user = {
      id: result.insertedId.toString(),
      email: normalizedEmail,
      role,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    res.status(201).json({ user });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }
    next(error);
  }
});

/**
 * PUT /api/users/bulk-role
 * Bulk update user roles (admin only)
 */
router.put('/bulk-role', async (req, res, next) => {
  try {
    const { userIds, role } = req.body;

    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ error: 'User IDs array is required' });
    }

    if (!role) {
      return res.status(400).json({ error: 'Role is required' });
    }

    // Validate role
    const validRoles = ['admin', 'editor', 'registered'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ 
        error: `Invalid role. Must be one of: ${validRoles.join(', ')}` 
      });
    }

    // Prevent admin from removing their own admin role
    if (role !== 'admin' && userIds.includes(req.user.userId)) {
      return res.status(400).json({ 
        error: 'You cannot remove your own admin role' 
      });
    }

    const db = await getDB();
    const objectIds = userIds
      .filter(id => ObjectId.isValid(id))
      .map(id => new ObjectId(id));

    if (objectIds.length === 0) {
      return res.status(400).json({ error: 'No valid user IDs provided' });
    }

    const result = await db.collection('users').updateMany(
      { _id: { $in: objectIds } },
      { 
        $set: { 
          role,
          updatedAt: new Date()
        }
      }
    );

    res.json({ 
      message: `Updated ${result.modifiedCount} user(s) to ${role} role`,
      modifiedCount: result.modifiedCount
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/users/:id
 * Get a specific user (admin only)
 */
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    const db = await getDB();
    const user = await db.collection('users').findOne(
      { _id: new ObjectId(id) },
      { projection: { passwordHash: 0 } }
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      user: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/users/:id/role
 * Update user role (admin only)
 */
router.put('/:id/role', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    // Validate role
    const validRoles = ['admin', 'editor', 'registered'];
    if (!role || !validRoles.includes(role)) {
      return res.status(400).json({ 
        error: `Invalid role. Must be one of: ${validRoles.join(', ')}` 
      });
    }

    // Prevent admin from removing their own admin role
    if (id === req.user.userId && role !== 'admin') {
      return res.status(400).json({ 
        error: 'You cannot remove your own admin role' 
      });
    }

    const db = await getDB();
    const result = await db.collection('users').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { 
        $set: { 
          role,
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after', projection: { passwordHash: 0 } }
    );

    if (!result.value) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      user: {
        id: result.value._id.toString(),
        email: result.value.email,
        role: result.value.role,
        createdAt: result.value.createdAt,
        updatedAt: result.value.updatedAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/users/:id/password
 * Reset user password (admin only)
 */
router.put('/:id/password', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { password } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({ 
        error: 'Password is required and must be at least 6 characters long' 
      });
    }

    const db = await getDB();
    const passwordHash = await bcrypt.hash(password, 10);

    const result = await db.collection('users').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { 
        $set: { 
          passwordHash,
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after', projection: { passwordHash: 0 } }
    );

    if (!result.value) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ 
      message: 'Password updated successfully',
      user: {
        id: result.value._id.toString(),
        email: result.value.email,
        role: result.value.role
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/users/:id
 * Delete a user (admin only)
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    // Prevent admin from deleting themselves
    if (id === req.user.userId) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    const db = await getDB();
    const result = await db.collection('users').deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
