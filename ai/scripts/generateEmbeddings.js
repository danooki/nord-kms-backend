/**
 * Script to generate embeddings for all wiki articles
 * Run this after creating wiki articles or when you need to regenerate embeddings
 * 
 * Usage: node ai/scripts/generateEmbeddings.js
 */

import { generateAllEmbeddings } from '../embeddings.js';

async function main() {
  try {
    console.log('Starting embedding generation...');
    await generateAllEmbeddings();
    console.log('Embedding generation complete!');
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

main();
