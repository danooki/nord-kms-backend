import express from 'express';
import { getDB } from '../../db/config.js';
import { ObjectId } from 'mongodb';
import { optionalAuth, authenticateToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/wiki
 * Get all wiki articles with visibility filtering:
 * - Public users: Only articles where isPublic = true
 * - Authenticated users (registered, editor, admin): All articles
 */
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const db = await getDB();
    
    // Build query based on user role
    let query = {};
    if (!req.user || (req.user.role === 'public')) {
      query.isPublic = true;
    }
    
    // Filter by tag if provided
    if (req.query.tag) {
      query.tags = req.query.tag;
    }

    const articles = await db.collection('wikiArticles')
      .aggregate([
        { $match: query },
        {
          $lookup: {
            from: 'categories',
            localField: 'categoryId',
            foreignField: '_id',
            as: 'category'
          }
        },
        {
          $lookup: {
            from: 'products',
            localField: 'productId',
            foreignField: '_id',
            as: 'product'
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: 'createdBy',
            foreignField: '_id',
            as: 'creator'
          }
        },
        {
          $project: {
            id: { $toString: '$_id' },
            title: 1,
            content: 1,
            tags: 1,
            is_public: '$isPublic',
            created_at: '$createdAt',
            updated_at: '$updatedAt',
            category_name: { $arrayElemAt: ['$category.name', 0] },
            product_name: { $arrayElemAt: ['$product.name', 0] },
            created_by_email: { $arrayElemAt: ['$creator.email', 0] }
          }
        },
        { $sort: { created_at: -1 } }
      ])
      .toArray();

    res.json({ articles });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/wiki/:id
 * Get a single wiki article (with visibility check)
 */
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const db = await getDB();

    let query = { _id: new ObjectId(id) };
    if (!req.user || (req.user.role === 'public')) {
      query.isPublic = true;
    }

    const article = await db.collection('wikiArticles')
      .aggregate([
        { $match: query },
        {
          $lookup: {
            from: 'categories',
            localField: 'categoryId',
            foreignField: '_id',
            as: 'category'
          }
        },
        {
          $lookup: {
            from: 'products',
            localField: 'productId',
            foreignField: '_id',
            as: 'product'
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: 'createdBy',
            foreignField: '_id',
            as: 'creator'
          }
        },
        {
          $project: {
            id: { $toString: '$_id' },
            title: 1,
            content: 1,
            tags: 1,
            is_public: '$isPublic',
            category_id: { $toString: '$categoryId' },
            product_id: { $toString: '$productId' },
            created_at: '$createdAt',
            updated_at: '$updatedAt',
            category_name: { $arrayElemAt: ['$category.name', 0] },
            product_name: { $arrayElemAt: ['$product.name', 0] },
            created_by_email: { $arrayElemAt: ['$creator.email', 0] }
          }
        }
      ])
      .toArray();

    if (article.length === 0) {
      return res.status(404).json({ error: 'Article not found or access denied' });
    }

    res.json({ article: article[0] });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/wiki
 * Create a new wiki article (admin and editor can create/edit)
 */
router.post('/', authenticateToken, requireRole('admin', 'editor'), async (req, res, next) => {
  try {
    const { title, content, category_id, product_id, tags = [], is_public = false } = req.body;

    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content required' });
    }

    const db = await getDB();

    // Ensure tags is an array
    const tagsArray = Array.isArray(tags) ? tags : [];

    const article = {
      title,
      content,
      categoryId: category_id ? new ObjectId(category_id) : null,
      productId: product_id ? new ObjectId(product_id) : null,
      tags: tagsArray,
      isPublic: is_public,
      createdBy: new ObjectId(req.user.userId),
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection('wikiArticles').insertOne(article);

    res.status(201).json({
      article: {
        id: result.insertedId.toString(),
        title: article.title,
        content: article.content,
        tags: article.tags,
        category_id: article.categoryId ? article.categoryId.toString() : null,
        product_id: article.productId ? article.productId.toString() : null,
        is_public: article.isPublic,
        created_at: article.createdAt,
        updated_at: article.updatedAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/wiki/:id
 * Update a wiki article (admin and editor can create/edit)
 */
router.put('/:id', authenticateToken, requireRole('admin', 'editor'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, content, category_id, product_id, tags, is_public } = req.body;

    const db = await getDB();

    const update = {
      updatedAt: new Date()
    };

    if (title !== undefined) update.title = title;
    if (content !== undefined) update.content = content;
    if (category_id !== undefined) update.categoryId = category_id ? new ObjectId(category_id) : null;
    if (product_id !== undefined) update.productId = product_id ? new ObjectId(product_id) : null;
    if (tags !== undefined) update.tags = Array.isArray(tags) ? tags : [];
    if (is_public !== undefined) update.isPublic = is_public;

    const result = await db.collection('wikiArticles').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: update },
      { returnDocument: 'after' }
    );

    if (!result.value) {
      return res.status(404).json({ error: 'Article not found' });
    }

    res.json({
      article: {
        id: result.value._id.toString(),
        title: result.value.title,
        content: result.value.content,
        tags: result.value.tags || [],
        category_id: result.value.categoryId ? result.value.categoryId.toString() : null,
        product_id: result.value.productId ? result.value.productId.toString() : null,
        is_public: result.value.isPublic,
        created_at: result.value.createdAt,
        updated_at: result.value.updatedAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/wiki/:id
 * Delete a wiki article (admin and editor can delete)
 */
router.delete('/:id', authenticateToken, requireRole('admin', 'editor'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const db = await getDB();

    const result = await db.collection('wikiArticles').deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Article not found' });
    }

    // Also delete associated embedding
    await db.collection('wikiEmbeddings').deleteOne({ wikiArticleId: new ObjectId(id) });

    res.json({ message: 'Article deleted successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/wiki/tags/list
 * Get all unique tags from wiki articles
 */
router.get('/tags/list', optionalAuth, async (req, res, next) => {
  try {
    const db = await getDB();
    
    // Build query based on user role
    let query = {};
    if (!req.user || (req.user.role === 'public')) {
      query.isPublic = true;
    }

    const tags = await db.collection('wikiArticles')
      .aggregate([
        { $match: query },
        { $unwind: { path: '$tags', preserveNullAndEmptyArrays: false } },
        { $group: { _id: '$tags' } },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, name: '$_id' } }
      ])
      .toArray();

    res.json({ tags: tags.map(t => t.name) });
  } catch (error) {
    next(error);
  }
});

export default router;
