import express from 'express';
import { getDB } from '../../db/config.js';
import { ObjectId } from 'mongodb';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { convertTicketToWiki } from '../services/ticketToWiki.js';

const router = express.Router();

/**
 * GET /api/tickets
 * Get all tickets (requires authentication - any authenticated user can view)
 */
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const db = await getDB();

    const tickets = await db.collection('tickets')
      .aggregate([
        {
          $lookup: {
            from: 'users',
            localField: 'createdBy',
            foreignField: '_id',
            as: 'creator'
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: 'assignedTo',
            foreignField: '_id',
            as: 'assignee'
          }
        },
        {
          $project: {
            id: { $toString: '$_id' },
            question: 1,
            answer: 1,
            status: 1,
            created_at: '$createdAt',
            updated_at: '$updatedAt',
            resolved_at: '$resolvedAt',
            created_by_email: { $arrayElemAt: ['$creator.email', 0] },
            assigned_to_email: { $arrayElemAt: ['$assignee.email', 0] }
          }
        },
        { $sort: { created_at: -1 } }
      ])
      .toArray();

    res.json({ tickets });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/tickets/:id
 * Get a single ticket (requires authentication - any authenticated user can view)
 */
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const db = await getDB();

    const tickets = await db.collection('tickets')
      .aggregate([
        { $match: { _id: new ObjectId(id) } },
        {
          $lookup: {
            from: 'users',
            localField: 'createdBy',
            foreignField: '_id',
            as: 'creator'
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: 'assignedTo',
            foreignField: '_id',
            as: 'assignee'
          }
        },
        {
          $project: {
            id: { $toString: '$_id' },
            question: 1,
            answer: 1,
            status: 1,
            created_at: '$createdAt',
            updated_at: '$updatedAt',
            resolved_at: '$resolvedAt',
            created_by_email: { $arrayElemAt: ['$creator.email', 0] },
            assigned_to_email: { $arrayElemAt: ['$assignee.email', 0] }
          }
        }
      ])
      .toArray();

    if (tickets.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    res.json({ ticket: tickets[0] });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/tickets
 * Create a new ticket (requires authentication - any authenticated user can create)
 */
router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const { question, assigned_to } = req.body;

    if (!question) {
      return res.status(400).json({ error: 'Question is required' });
    }

    const db = await getDB();

    const ticket = {
      question,
      answer: null,
      status: 'open',
      createdBy: new ObjectId(req.user.userId),
      assignedTo: assigned_to ? new ObjectId(assigned_to) : null,
      createdAt: new Date(),
      updatedAt: new Date(),
      resolvedAt: null
    };

    const result = await db.collection('tickets').insertOne(ticket);

    res.status(201).json({
      ticket: {
        id: result.insertedId.toString(),
        ...ticket,
        created_at: ticket.createdAt,
        updated_at: ticket.updatedAt,
        resolved_at: ticket.resolvedAt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/tickets/:id
 * Update a ticket (answer, status, etc.) - Only admin and editor can answer tickets
 */
router.put('/:id', authenticateToken, requireRole('admin', 'editor'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { question, answer, status, assigned_to } = req.body;

    const db = await getDB();

    const update = {
      updatedAt: new Date()
    };

    if (question !== undefined) update.question = question;
    if (answer !== undefined) update.answer = answer;
    if (status !== undefined) {
      update.status = status;
      if (status === 'resolved') {
        update.resolvedAt = new Date();
      }
    }
    if (assigned_to !== undefined) update.assignedTo = assigned_to ? new ObjectId(assigned_to) : null;

    const result = await db.collection('tickets').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: update },
      { returnDocument: 'after' }
    );

    if (!result.value) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const ticket = {
      id: result.value._id.toString(),
      question: result.value.question,
      answer: result.value.answer,
      status: result.value.status,
      created_by: result.value.createdBy.toString(),
      assigned_to: result.value.assignedTo?.toString() || null,
      created_at: result.value.createdAt,
      updated_at: result.value.updatedAt,
      resolved_at: result.value.resolvedAt
    };

    // If ticket was just resolved and has an answer, convert to wiki article
    if (status === 'resolved' && ticket.answer) {
      try {
        await convertTicketToWiki(ticket);
      } catch (wikiError) {
        console.error('Error converting ticket to wiki:', wikiError);
        // Don't fail the ticket update if wiki conversion fails
      }
    }

    res.json({ ticket });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/tickets/:id
 * Delete a ticket (admin only)
 */
router.delete('/:id', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const db = await getDB();

    const result = await db.collection('tickets').deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    res.json({ message: 'Ticket deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
