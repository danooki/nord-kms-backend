import { OpenAIEmbeddings } from '@langchain/openai';
import { getDB } from '../db/config.js';
import { ObjectId } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

const embeddings = new OpenAIEmbeddings({
  openAIApiKey: process.env.OPENAI_API_KEY,
  modelName: 'text-embedding-3-small', // or 'text-embedding-ada-002'
});

/**
 * Generate embedding for a wiki article and store it in MongoDB
 */
export async function generateEmbedding(wikiArticleId, content) {
  try {
    // Generate embedding using OpenAI
    const embeddingVector = await embeddings.embedQuery(content);

    const db = await getDB();

    // Store in MongoDB (for Atlas Vector Search)
    await db.collection('wikiEmbeddings').updateOne(
      { wikiArticleId: new ObjectId(wikiArticleId) },
      {
        $set: {
          wikiArticleId: new ObjectId(wikiArticleId),
          embedding: embeddingVector,
          createdAt: new Date()
        }
      },
      { upsert: true }
    );

    console.log(`Embedding generated and stored for wiki article ${wikiArticleId}`);
    return embeddingVector;
  } catch (error) {
    console.error('Error generating embedding:', error);
    throw error;
  }
}

/**
 * Generate embeddings for all wiki articles (batch processing)
 */
export async function generateAllEmbeddings() {
  try {
    const db = await getDB();

    // Get all wiki articles without embeddings
    const articlesWithEmbeddings = await db.collection('wikiEmbeddings')
      .find({})
      .project({ wikiArticleId: 1 })
      .toArray();

    const embeddingIds = articlesWithEmbeddings.map(e => e.wikiArticleId);

    const articles = await db.collection('wikiArticles')
      .find({ _id: { $nin: embeddingIds } })
      .toArray();

    console.log(`Found ${articles.length} articles without embeddings`);

    for (const article of articles) {
      try {
        await generateEmbedding(article._id.toString(), article.content);
        // Small delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`Error processing article ${article._id}:`, error);
      }
    }

    console.log('Batch embedding generation complete');
  } catch (error) {
    console.error('Error in batch embedding generation:', error);
    throw error;
  }
}

/**
 * Regenerate embeddings for all articles (useful after content updates)
 */
export async function regenerateAllEmbeddings() {
  try {
    const db = await getDB();

    // Delete all existing embeddings
    await db.collection('wikiEmbeddings').deleteMany({});

    // Regenerate all
    await generateAllEmbeddings();
  } catch (error) {
    console.error('Error regenerating embeddings:', error);
    throw error;
  }
}
