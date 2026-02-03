import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/nordiko_kms';
const dbName = process.env.DB_NAME || 'nordiko_kms';

let client;
let db;

// Connect to MongoDB
export async function connectDB() {
  try {
    if (!client) {
      client = new MongoClient(uri);
      await client.connect();
      db = client.db(dbName);
      console.log('Connected to MongoDB database');
      
      // Create indexes
      await createIndexes();
    }
    return db;
  } catch (error) {
    console.error('Error connecting to MongoDB:', error);
    throw error;
  }
}

// Create necessary indexes
async function createIndexes() {
  try {
    // Users indexes
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    
    // Wiki articles indexes
    await db.collection('wikiArticles').createIndex({ isPublic: 1 });
    await db.collection('wikiArticles').createIndex({ categoryId: 1 });
    await db.collection('wikiArticles').createIndex({ productId: 1 });
    await db.collection('wikiArticles').createIndex({ createdBy: 1 });
    await db.collection('wikiArticles').createIndex({ tags: 1 });
    
    // Wiki embeddings indexes
    await db.collection('wikiEmbeddings').createIndex({ wikiArticleId: 1 }, { unique: true });
    
    // Tickets indexes
    await db.collection('tickets').createIndex({ status: 1 });
    await db.collection('tickets').createIndex({ createdBy: 1 });
    await db.collection('tickets').createIndex({ assignedTo: 1 });
    
    // Categories indexes
    await db.collection('categories').createIndex({ name: 1 }, { unique: true });
    
    console.log('Database indexes created');
  } catch (error) {
    console.error('Error creating indexes:', error);
    // Don't throw - indexes might already exist
  }
}

// Get database instance
export async function getDB() {
  if (!db) {
    await connectDB();
  }
  if (!db) {
    throw new Error('Database connection not established. Please check MongoDB connection.');
  }
  return db;
}

// Close connection
export async function closeDB() {
  if (client) {
    await client.close();
    console.log('MongoDB connection closed');
  }
}

// Export default for backward compatibility
export default {
  connectDB,
  getDB,
  closeDB
};
