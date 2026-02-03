import express from 'express';
import { getDB } from '../../db/config.js';
import { ObjectId } from 'mongodb';
import { authenticateToken, requireRole, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/products
 * Get all products (public endpoint)
 */
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const db = await getDB();

    const products = await db.collection('products')
      .find({})
      .sort({ name: 1 })
      .toArray();

    res.json({
      products: products.map(prod => ({
        id: prod._id.toString(),
        name: prod.name,
        description: prod.description || '',
        created_at: prod.createdAt
      }))
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/products/:id
 * Get a single product
 */
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const db = await getDB();

    const product = await db.collection('products').findOne({ _id: new ObjectId(id) });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({
      product: {
        id: product._id.toString(),
        name: product.name,
        description: product.description || '',
        created_at: product.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/products
 * Create a new product (admin only - similar to categories)
 */
router.post('/', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const { name, description } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Product name is required' });
    }

    const db = await getDB();

    const product = {
      name,
      description: description || '',
      createdAt: new Date()
    };

    const result = await db.collection('products').insertOne(product);

    res.status(201).json({
      product: {
        id: result.insertedId.toString(),
        name: product.name,
        description: product.description,
        created_at: product.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/products/:id
 * Update a product (admin only - similar to categories)
 */
router.put('/:id', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    const db = await getDB();

    const update = {};
    if (name !== undefined) update.name = name;
    if (description !== undefined) update.description = description;

    const result = await db.collection('products').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: update },
      { returnDocument: 'after' }
    );

    if (!result.value) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({
      product: {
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
 * DELETE /api/products/:id
 * Delete a product (admin only - similar to categories)
 */
router.delete('/:id', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const db = await getDB();

    // Check if product is used by any articles
    const articlesCount = await db.collection('wikiArticles').countDocuments({
      productId: new ObjectId(id)
    });

    if (articlesCount > 0) {
      return res.status(400).json({ 
        error: `Cannot delete product: ${articlesCount} article(s) are using this product` 
      });
    }

    const result = await db.collection('products').deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
