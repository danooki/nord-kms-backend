import express from 'express';
import { optionalAuth } from '../middleware/auth.js';
import { generateRAGAnswer } from '../../ai/retrieval.js';

const router = express.Router();

/**
 * POST /api/chatbot/ask
 * Chatbot endpoint that uses RAG to answer questions
 * Visibility is automatically handled based on user role:
 * - Public users: Only searches public articles
 * - Authenticated users (registered, editor, admin): Searches all articles
 */
router.post('/ask', optionalAuth, async (req, res, next) => {
  try {
    const { question } = req.body;

    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      return res.status(400).json({ error: 'Question is required' });
    }

    // Determine if user should only see public articles
    const isPublicOnly = !req.user || (req.user.role === 'public');

    // Generate RAG answer
    const result = await generateRAGAnswer(question.trim(), isPublicOnly);

    res.json({
      question,
      answer: result.answer,
      sources: result.sources,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Chatbot error:', error);
    next(error);
  }
});

export default router;
