import { getDB } from '../../db/config.js';
import { ObjectId } from 'mongodb';
import { generateEmbedding } from '../../ai/embeddings.js';

/**
 * Convert a resolved ticket to a wiki article
 * This is the core "Ticket-to-Wiki" pipeline function
 */
export async function convertTicketToWiki(ticket) {
  if (!ticket.answer || ticket.status !== 'resolved') {
    throw new Error('Ticket must be resolved with an answer to convert to wiki');
  }

  const db = await getDB();

  // Generate a title from the question (first 100 chars or question itself)
  const title = ticket.question.length > 100 
    ? ticket.question.substring(0, 97) + '...'
    : ticket.question;

  // Create wiki article content combining question and answer
  const content = `**Question:**\n${ticket.question}\n\n**Answer:**\n${ticket.answer}`;

  // Insert wiki article
  const wikiArticle = {
    title,
    content,
    categoryId: null, // can be set later
    productId: null,
    isPublic: false, // default to private, can be made public later
    createdBy: new ObjectId(ticket.created_by),
    createdAt: new Date(),
    updatedAt: new Date()
  };

  const result = await db.collection('wikiArticles').insertOne(wikiArticle);
  const wikiArticleId = result.insertedId.toString();

  // Generate and store embedding for RAG
  try {
    await generateEmbedding(wikiArticleId, content);
  } catch (error) {
    console.error('Error generating embedding for wiki article:', error);
    // Continue even if embedding fails - it can be regenerated later
  }

  console.log(`Ticket #${ticket.id} converted to Wiki Article #${wikiArticleId}`);

  return {
    id: wikiArticleId,
    ...wikiArticle
  };
}
