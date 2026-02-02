import { OpenAIEmbeddings } from '@langchain/openai';
import { ChatOpenAI } from '@langchain/openai';
import { getDB } from '../db/config.js';
import { ObjectId } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

const embeddings = new OpenAIEmbeddings({
  openAIApiKey: process.env.OPENAI_API_KEY,
  modelName: 'text-embedding-3-small',
});

const llm = new ChatOpenAI({
  openAIApiKey: process.env.OPENAI_API_KEY,
  modelName: 'gpt-4o-mini', // or 'gpt-3.5-turbo' for cost savings
  temperature: 0.7,
});

/**
 * Search for similar wiki articles using MongoDB Atlas Vector Search
 * @param {string} query - User's question
 * @param {number} limit - Number of results to return
 * @param {boolean} isPublicOnly - If true, only search public articles
 * @returns {Array} Array of similar wiki articles with similarity scores
 */
export async function searchSimilarArticles(query, limit = 5, isPublicOnly = false) {
  try {
    const db = await getDB();

    // Generate embedding for the query
    const queryEmbedding = await embeddings.embedQuery(query);

    // Build aggregation pipeline for Atlas Vector Search
    const pipeline = [
      // Vector search stage
      {
        $vectorSearch: {
          index: 'vector_index', // Name of your Atlas Vector Search index
          path: 'embedding',
          queryVector: queryEmbedding,
          numCandidates: limit * 10, // Number of candidates to consider
          limit: limit
        }
      },
      // Join with wikiArticles to get article details
      {
        $lookup: {
          from: 'wikiArticles',
          localField: 'wikiArticleId',
          foreignField: '_id',
          as: 'article'
        }
      },
      {
        $unwind: '$article'
      },
      // Filter by visibility if needed
      ...(isPublicOnly ? [{ $match: { 'article.isPublic': true } }] : []),
      // Project fields
      {
        $project: {
          id: { $toString: '$article._id' },
          title: '$article.title',
          content: '$article.content',
          is_public: '$article.isPublic',
          similarity: { $meta: 'vectorSearchScore' }
        }
      }
    ];

    const results = await db.collection('wikiEmbeddings').aggregate(pipeline).toArray();

    return results;
  } catch (error) {
    console.error('Error searching similar articles:', error);
    
    // Fallback: If Atlas Vector Search is not configured, use manual cosine similarity
    // This is a temporary fallback for development
    if (error.message && error.message.includes('vectorSearch')) {
      console.warn('Atlas Vector Search not configured, using fallback method');
      return await fallbackVectorSearch(query, limit, isPublicOnly);
    }
    
    throw error;
  }
}

/**
 * Fallback vector search using manual cosine similarity calculation
 * This is slower but works without Atlas Vector Search configured
 */
async function fallbackVectorSearch(query, limit, isPublicOnly) {
  try {
    const db = await getDB();
    
    // Generate query embedding
    const queryEmbedding = await embeddings.embedQuery(query);
    
    // Get all embeddings
    const allEmbeddings = await db.collection('wikiEmbeddings').find({}).toArray();
    
    // Calculate cosine similarity for each
    const similarities = [];
    for (const doc of allEmbeddings) {
      const article = await db.collection('wikiArticles').findOne({ _id: doc.wikiArticleId });
      
      if (!article) continue;
      if (isPublicOnly && !article.isPublic) continue;
      
      // Calculate cosine similarity
      const similarity = cosineSimilarity(queryEmbedding, doc.embedding);
      
      similarities.push({
        id: article._id.toString(),
        title: article.title,
        content: article.content,
        is_public: article.isPublic,
        similarity
      });
    }
    
    // Sort by similarity and return top results
    return similarities
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);
  } catch (error) {
    console.error('Error in fallback vector search:', error);
    return [];
  }
}

/**
 * Calculate cosine similarity between two vectors
 */
function cosineSimilarity(vecA, vecB) {
  if (vecA.length !== vecB.length) return 0;
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Generate an answer using RAG (Retrieval-Augmented Generation)
 * @param {string} question - User's question
 * @param {boolean} isPublicOnly - If true, only use public articles
 * @returns {Object} Answer object with response and sources
 */
export async function generateRAGAnswer(question, isPublicOnly = false) {
  try {
    // Retrieve relevant articles
    const similarArticles = await searchSimilarArticles(question, 5, isPublicOnly);

    if (similarArticles.length === 0) {
      return {
        answer: "I couldn't find any relevant information in the knowledge base to answer your question.",
        sources: []
      };
    }

    // Build context from retrieved articles
    const context = similarArticles
      .map((article, index) => `[${index + 1}] ${article.title}\n${article.content}`)
      .join('\n\n---\n\n');

    // Create prompt for LLM
    const prompt = `You are a helpful assistant answering questions based on the following knowledge base articles.

Knowledge Base Articles:
${context}

Question: ${question}

Please provide a helpful answer based on the knowledge base articles above. If the answer isn't in the articles, say so. Cite which article(s) you used by referencing their numbers [1], [2], etc.`;

    // Generate answer using LLM
    const response = await llm.invoke(prompt);
    const answer = response.content;

    // Format sources
    const sources = similarArticles.map(article => ({
      id: article.id,
      title: article.title,
      similarity: article.similarity || 0
    }));

    return {
      answer,
      sources
    };
  } catch (error) {
    console.error('Error generating RAG answer:', error);
    throw error;
  }
}
