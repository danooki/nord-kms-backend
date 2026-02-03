import express from 'express';
import { getDB } from '../../db/config.js';
import { ObjectId } from 'mongodb';
import { authenticateToken, requireRole, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/categories
 * Get all categories (public endpoint)
 */
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const db = await getDB();

    const categories = await db.collection('categories')
      .find({})
      .sort({ name: 1 })
      .toArray();

    res.json({
      categories: categories.map(cat => ({
        id: cat._id.toString(),
        name: cat.name,
        description: cat.description || '',
        created_at: cat.createdAt
      }))
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/categories/:id
 * Get a single category
 */
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const db = await getDB();

    const category = await db.collection('categories').findOne({ _id: new ObjectId(id) });

    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    res.json({
      category: {
        id: category._id.toString(),
        name: category.name,
        description: category.description || '',
        created_at: category.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/categories
 * Create a new category (admin only - category definitions)
 */
router.post('/', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const { name, description } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Category name is required' });
    }

    const db = await getDB();

    // Check if category already exists
    const existing = await db.collection('categories').findOne({ name });
    if (existing) {
      return res.status(400).json({ error: 'Category with this name already exists' });
    }

    const category = {
      name,
      description: description || '',
      createdAt: new Date()
    };

    const result = await db.collection('categories').insertOne(category);

    res.status(201).json({
      category: {
        id: result.insertedId.toString(),
        name: category.name,
        description: category.description,
        created_at: category.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/categories/:id
 * Update a category (admin only - category definitions)
 */
router.put('/:id', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    const db = await getDB();

    const update = {};
    if (name !== undefined) update.name = name;
    if (description !== undefined) update.description = description;

    // Check if name conflicts with another category
    if (name) {
      const existing = await db.collection('categories').findOne({ 
        name,
        _id: { $ne: new ObjectId(id) }
      });
      if (existing) {
        return res.status(400).json({ error: 'Category with this name already exists' });
      }
    }

    const result = await db.collection('categories').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: update },
      { returnDocument: 'after' }
    );

    if (!result.value) {
      return res.status(404).json({ error: 'Category not found' });
    }

    res.json({
      category: {
        id: result.value._id.toString(),
        name: result.value.name,
        description: result.value.description || '',
        created_at: result.value.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/categories/:id
 * Delete a category (admin only - category definitions)
 */
router.delete('/:id', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const db = await getDB();

    // Check if category is used by any articles
    const articlesCount = await db.collection('wikiArticles').countDocuments({
      categoryId: new ObjectId(id)
    });

    if (articlesCount > 0) {
      return res.status(400).json({ 
        error: `Cannot delete category: ${articlesCount} article(s) are using this category` 
      });
    }

    const result = await db.collection('categories').deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }

    res.json({ message: 'Category deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
